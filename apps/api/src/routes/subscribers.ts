import { Hono } from "hono";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { subscribers, type CapsuleDb } from "@kcom/db";
import { validate } from "../validate.js";
import { DEFAULT_TRUSTED_PROXY_HOPS, requestClientIp } from "../client-ip.js";
import { overLimit } from "../rate-limit.js";
import type { Mailer } from "../mailer.js";
import { signSubscriberToken, verifySubscriberToken } from "../subscriber-tokens.js";
import type { BotCheck } from "./contact.js";
import { ministryName } from "@kcom/brand";

/** Pages on the web site the confirm and unsubscribe links land on. */
const pages = {
  confirmed: "/subscribe/confirmed",
  expired: "/subscribe/expired",
  unsubscribed: "/subscribe/unsubscribed",
} as const;

const IP_LIMIT = { max: 5, windowMs: 60 * 60 * 1000 };
const EMAIL_LIMIT = { max: 3, windowMs: 60 * 60 * 1000 };

// Mirrors the web form's email rule (apps/web/src/lib/signup.ts).
const body = z.object({
  email: z
    .string()
    .trim()
    .max(320)
    .regex(/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/),
  turnstileToken: z.string().max(4000).optional(),
  /** Honeypot: hidden on the form, so only bots fill it. */
  hp_url: z.string().max(2000).optional(),
});

const NAME_MAX = 100;
const NAME_LIMIT = { max: 10, windowMs: 60 * 60 * 1000 };
const nameBody = z.object({
  token: z.string().max(500),
  // Control characters have no place in a name; trimmed before the length rules apply.
  name: z
    .string()
    .trim()
    .min(1)
    .max(NAME_MAX)
    // eslint-disable-next-line no-control-regex
    .regex(/^[^\u0000-\u001f\u007f]+$/),
});

export type SubscriberRouteOptions = {
  /** Signs confirm and unsubscribe tokens. */
  secret: string;
  /** Public URL of this API: the base of the emailed links. */
  apiUrl: string;
  /** Public URL of the web site: where confirm and unsubscribe links redirect. */
  webUrl: string;
  mailer: Mailer;
  botCheck?: BotCheck;
  trustedProxyHops?: number;
};

/**
 * Startup check for the signup settings. Throws when the token secret is empty, or in
 * production when SITE_URL is missing (links would redirect nowhere); warns in development.
 */
export function assertSignupConfig(
  { secret, webUrl }: { secret?: string; webUrl?: string },
  production: boolean,
) {
  if (!secret) throw new Error("BETTER_AUTH_SECRET must be set: it signs subscriber links");
  if (!webUrl) {
    if (production) throw new Error("SITE_URL must be set in production: links redirect to it");
    console.warn("SITE_URL is not set: subscriber links will redirect to relative paths");
  }
}

export function subscriberRoutes(
  db: CapsuleDb,
  {
    secret,
    apiUrl,
    webUrl,
    mailer,
    botCheck,
    trustedProxyHops = DEFAULT_TRUSTED_PROXY_HOPS,
  }: SubscriberRouteOptions,
) {
  const api = apiUrl.replace(/\/+$/, "");
  const web = webUrl.replace(/\/+$/, "");
  return (
    new Hono()
      // Tokens signed with an empty secret would be forgeable: refuse until one is configured.
      .use(async (c, next) => {
        if (secret) return next();
        return c.json({ error: { code: "unavailable", message: "signup unavailable" } }, 503);
      })
      .post("/", validate("json", body), async (c) => {
        const { email, turnstileToken, hp_url } = c.req.valid("json");
        // Answers like a real signup so a bot cannot tell it was caught.
        if (hp_url) {
          console.warn("[subscribers] honeypot triggered; signup discarded");
          return c.body(null, 202);
        }
        const ip = requestClientIp(c, trustedProxyHops);
        if (ip && (await overLimit(db, `signup-ip:${ip}`, IP_LIMIT))) {
          console.warn(`[subscribers] rate limit exceeded (ip: ${ip})`);
          return c.json(
            { error: { code: "rate_limited", message: "Too many signups. Try again later." } },
            429,
          );
        }
        if (botCheck && !(await botCheck({ token: turnstileToken, ip }))) {
          console.warn("[subscribers] bot check failed; signup discarded");
          return c.json(
            { error: { code: "verification_failed", message: "Could not verify you are human." } },
            400,
          );
        }
        // Over the per-address limit still answers 202, so the response never depends on the address.
        if (await overLimit(db, `signup-email:${email.toLowerCase()}`, EMAIL_LIMIT))
          return c.body(null, 202);

        const [existing] = await db
          .select({ id: subscribers.id, status: subscribers.status })
          .from(subscribers)
          .where(sql`lower(${subscribers.email}) = ${email.toLowerCase()}`);
        if (existing?.status === "confirmed") return c.body(null, 202);

        const id = existing?.id ?? crypto.randomUUID();
        const token = signSubscriberToken(secret, "confirm", id);
        if (existing) {
          await db
            .update(subscribers)
            .set({
              status: "pending",
              confirmToken: token,
              unsubscribedAt: null,
              updatedAt: new Date(),
            })
            .where(eq(subscribers.id, id));
        } else {
          await db
            .insert(subscribers)
            .values({ id, email, status: "pending", confirmToken: token, source: "website" })
            .onConflictDoNothing();
        }
        // Not awaited, so a new address and an already-confirmed one answer in the same time.
        void mailer
          .sendSubscriberConfirmation(
            email,
            `${api}/subscribers/confirm?token=${encodeURIComponent(token)}`,
          )
          .catch((err) => console.error("[subscribers] confirmation email failed:", err));
        return c.body(null, 202);
      })
      // Confirming by GET can be triggered by email link scanners. That is accepted: a scanner
      // can only confirm an address that was already asked to confirm, and the owner can opt out.
      .get("/confirm", async (c) => {
        const token = c.req.query("token") ?? "";
        const id = verifySubscriberToken(secret, "confirm", token);
        if (!id) return c.redirect(web + pages.expired);
        const [row] = await db
          .select({ status: subscribers.status, confirmToken: subscribers.confirmToken })
          .from(subscribers)
          .where(eq(subscribers.id, id));
        const confirmed = () =>
          c.redirect(
            `${web}${pages.confirmed}?t=${encodeURIComponent(signSubscriberToken(secret, "name", id))}`,
          );
        if (row?.status === "confirmed") return confirmed();
        // Only the newest emailed token works; a later signup or unsubscribe replaces or clears it.
        if (!row || row.status !== "pending" || row.confirmToken !== token)
          return c.redirect(web + pages.expired);
        await db
          .update(subscribers)
          .set({
            status: "confirmed",
            confirmedAt: new Date(),
            confirmToken: null,
            updatedAt: new Date(),
          })
          .where(eq(subscribers.id, id));
        return confirmed();
      })
      // Sets the name from the confirmed page. The signed token from the confirm redirect says who
      // the subscriber is, so no email travels in a URL.
      .post("/name", validate("json", nameBody), async (c) => {
        const { token, name } = c.req.valid("json");
        const id = verifySubscriberToken(secret, "name", token);
        if (!id)
          return c.json(
            { error: { code: "invalid_token", message: "This link has expired." } },
            400,
          );
        // Limited per subscriber, not per IP: the web server makes this call on the visitor's
        // behalf, so an IP bucket would be shared by every visitor. The signed token cannot be forged.
        if (await overLimit(db, `name-subscriber:${id}`, NAME_LIMIT))
          return c.json(
            { error: { code: "rate_limited", message: "Too many attempts. Try again later." } },
            429,
          );
        const [row] = await db
          .update(subscribers)
          .set({ name, updatedAt: new Date() })
          .where(and(eq(subscribers.id, id), eq(subscribers.status, "confirmed")))
          .returning({ id: subscribers.id });
        if (!row)
          return c.json(
            { error: { code: "invalid_token", message: "This link has expired." } },
            400,
          );
        return c.body(null, 204);
      })
      // A GET only shows a button: link scanners follow links but do not submit forms, so they
      // cannot unsubscribe anyone. The POST does the work and also serves RFC 8058 one-click
      // (List-Unsubscribe-Post) from mail clients.
      .get("/unsubscribe", (c) => {
        const token = c.req.query("token") ?? "";
        if (!verifySubscriberToken(secret, "unsubscribe", token))
          return c.redirect(web + pages.expired);
        return c.html(
          `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Unsubscribe</title>` +
            `<body style="font-family:system-ui,sans-serif;max-width:32rem;margin:4rem auto;padding:0 1rem">` +
            `<h1>Unsubscribe</h1><p>Stop receiving email from ${ministryName}?</p>` +
            `<form method="post" action="${api}/subscribers/unsubscribe?token=${encodeURIComponent(token)}"><button type="submit">Unsubscribe</button></form></body>`,
        );
      })
      .post("/unsubscribe", async (c) => {
        const id = verifySubscriberToken(secret, "unsubscribe", c.req.query("token") ?? "");
        if (!id) return c.redirect(web + pages.expired, 303);
        const [row] = await db
          .update(subscribers)
          .set({
            status: "unsubscribed",
            unsubscribedAt: new Date(),
            confirmToken: null,
            updatedAt: new Date(),
          })
          .where(eq(subscribers.id, id))
          .returning({ id: subscribers.id });
        return c.redirect(web + (row ? pages.unsubscribed : pages.expired), 303);
      })
  );
}
