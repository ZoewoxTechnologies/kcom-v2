import { Hono, type Context } from "hono";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { donations, type CapsuleDb } from "@kcom/db";
import { abandonStaleDonations } from "../donation-sweep.js";
import { HttpError } from "../errors.js";
import { requireDonationsEnabled } from "../require-donations-enabled.js";
import { validate } from "../validate.js";
import { DEFAULT_TRUSTED_PROXY_HOPS, requestClientIp } from "../client-ip.js";
import { overLimit, type RateLimit } from "../rate-limit.js";
import { PaystackError, type PaystackClient } from "../paystack.js";
import type { BotCheck } from "./contact.js";

/** Smallest gift, in whole naira. */
export const MIN_DONATION_NAIRA = 1000;
/** A sanity cap so a typo cannot start a nonsensical charge (₦100 million). */
export const MAX_DONATION_NAIRA = 100_000_000;
export const DONATION_RATE_LIMIT = { max: 10, windowMs: 60 * 60 * 1000 };
/** The thank-you page polls the status, so this allows a poll every second or so. */
export const DONATION_STATUS_RATE_LIMIT = { max: 120, windowMs: 60 * 1000 };

const body = z.strictObject({
  /** Whole naira; converted to kobo here, never taken from the client in kobo. */
  amountNaira: z
    .number({ error: "Please enter an amount." })
    .int("Please enter a whole number of naira.")
    .min(MIN_DONATION_NAIRA, "The minimum gift is ₦1,000.")
    .max(MAX_DONATION_NAIRA, "That amount is too large."),
  name: z
    .string()
    .trim()
    .min(1, "Please enter your name.")
    .max(200, "Please keep your name under 200 characters."),
  email: z
    .string()
    .trim()
    .min(1, "Please enter your email address.")
    .max(320, "That email address is too long.")
    .regex(/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, "Please enter a full email address."),
  anonymous: z.boolean().default(false),
  frequency: z.enum(["one_off", "monthly"]).default("one_off"),
  /** Token from the form's bot check, handed to the configured BotCheck. */
  botToken: z.string().max(4000).optional(),
});

/** What our reference generator produces: `kcom_` and a UUID without dashes. */
const referenceParam = z.object({ reference: z.string().regex(/^kcom_[0-9a-f]{32}$/) });

/**
 * Counts this request against the caller's IP under `scope`. With no client IP there is nothing to
 * count, so the limit is skipped with a warning; `ip` is returned for callers that need it.
 */
async function countByIp(
  db: CapsuleDb,
  c: Context,
  trustedProxyHops: number,
  scope: string,
  limit: RateLimit,
): Promise<{ ip: string | undefined; limited: boolean }> {
  const ip = requestClientIp(c, trustedProxyHops);
  if (!ip) {
    console.warn(
      `[donations] no client IP available; ${scope} rate limit skipped for this request`,
    );
    return { ip, limited: false };
  }
  const limited = await overLimit(db, `${scope}:${ip}`, limit);
  if (limited) console.warn(`[donations] ${scope} rate limit exceeded (ip: ${ip})`);
  return { ip, limited };
}

export type DonationsOptions = {
  /** Routes answer 404 unless true (DONATIONS_ENABLED). */
  enabled: boolean;
  /** Undefined means giving is not configured: starting a gift answers 503. */
  paystack?: PaystackClient;
  trustedProxyHops?: number;
  botCheck?: BotCheck;
  /** Public web site URL (SITE_URL); the donor returns to `${siteUrl}/give/thank-you` after paying. */
  siteUrl?: string;
};

export const donationRoutes = (
  db: CapsuleDb,
  {
    enabled,
    paystack,
    trustedProxyHops = DEFAULT_TRUSTED_PROXY_HOPS,
    botCheck,
    siteUrl,
  }: DonationsOptions,
) =>
  new Hono()
    .use(requireDonationsEnabled(enabled))
    .post("/start", validate("json", body), async (c) => {
      const { amountNaira, name, email, anonymous, frequency, botToken } = c.req.valid("json");
      if (frequency === "monthly") {
        throw new HttpError(501, "not_supported", "Monthly giving is not available yet.");
      }
      if (!paystack) {
        console.error("[donations] enabled but PAYSTACK_SECRET_KEY is not set");
        throw new HttpError(503, "unavailable", "Online giving is not available right now.");
      }
      const { ip, limited } = await countByIp(
        db,
        c,
        trustedProxyHops,
        "donations",
        DONATION_RATE_LIMIT,
      );
      if (limited) {
        throw new HttpError(
          429,
          "rate_limited",
          "You have tried too many times. Please try again later.",
        );
      }
      if (botCheck && !(await botCheck({ token: botToken, ip }))) {
        console.warn("[donations] bot check failed");
        throw new HttpError(
          400,
          "verification_failed",
          "We could not verify that you are human. Please try again.",
        );
      }

      const amountKobo = amountNaira * 100;
      const reference = `kcom_${crypto.randomUUID().replaceAll("-", "")}`;
      const [row] = await db
        .insert(donations)
        .values({
          reference,
          amountKobo,
          donorName: name,
          donorEmail: email,
          anonymous,
          kind: "one_off",
        })
        .returning({ id: donations.id });

      try {
        const tx = await paystack.initializeTransaction({
          email,
          amountKobo,
          reference,
          metadata: { donationId: row!.id, fund: "partnership" },
          ...(siteUrl ? { callbackUrl: `${siteUrl.replace(/\/+$/, "")}/give/thank-you` } : {}),
        });
        return c.json(
          {
            reference,
            authorizationUrl: tx.authorizationUrl,
            accessCode: tx.accessCode,
          },
          201,
        );
      } catch (err) {
        if (!(err instanceof PaystackError)) throw err;
        console.error("[donations] Paystack initialize failed:", err.message);
        await db.update(donations).set({ status: "failed" }).where(eq(donations.id, row!.id));
        throw new HttpError(
          502,
          "payment_unavailable",
          "We could not start your gift. Please try again.",
        );
      }
    })
    /** Status of one gift for the thank-you page to poll. Only fields safe to show the donor. */
    .get("/:reference", validate("param", referenceParam), async (c) => {
      const { limited } = await countByIp(
        db,
        c,
        trustedProxyHops,
        "donation-status",
        DONATION_STATUS_RATE_LIMIT,
      );
      if (limited) {
        throw new HttpError(429, "rate_limited", "Too many requests. Please try again shortly.");
      }
      await abandonStaleDonations(db);
      const [row] = await db
        .select({
          reference: donations.reference,
          status: donations.status,
          amountKobo: donations.amountKobo,
          currency: donations.currency,
          kind: donations.kind,
          paidAt: donations.paidAt,
        })
        .from(donations)
        .where(eq(donations.reference, c.req.valid("param").reference));
      if (!row) throw new HttpError(404, "not_found", "We could not find that gift.");
      c.header("Cache-Control", "no-store");
      return c.json(row);
    });
