import { Hono } from "hono";
import { z } from "zod";
import { contactMessages, type CapsuleDb } from "@kcom/db";
import { partnerTypes } from "@kcom/db/contact-topics";
import { validate } from "../validate.js";
import { DEFAULT_TRUSTED_PROXY_HOPS, requestClientIp } from "../client-ip.js";
import type { Mailer } from "../mailer.js";
import { overRateLimit } from "../contact-spam.js";
import type { BotCheck } from "./contact.js";

// Mirrors the partner page's rules (apps/web/src/lib/partnership.ts), plus length caps.
const body = z.strictObject({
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
  partnerTypes: z
    .array(z.enum(partnerTypes))
    .min(1, "Choose at least one way to partner.")
    .max(partnerTypes.length),
  /** Honeypot: hidden on the form, so only bots fill it. */
  hp_url: z.string().max(2000).optional(),
  /** Token from the form's bot check, handed to the configured BotCheck. */
  botToken: z.string().max(4000).optional(),
});

/**
 * Partnership requests from the partner page. They are saved as contact messages with the
 * "partnership" topic, so they share the contact rate limit and appear in the admin inbox.
 */
export const partnershipRoutes = (
  db: CapsuleDb,
  trustedProxyHops = DEFAULT_TRUSTED_PROXY_HOPS,
  botCheck?: BotCheck,
  mailer?: Mailer,
) =>
  new Hono()
    .use(async (c, next) => {
      const raw = (await c.req.json().catch(() => null)) as { hp_url?: unknown } | null;
      if (typeof raw?.hp_url === "string" && raw.hp_url.length > 0) {
        console.warn("[partnership] honeypot triggered; request discarded");
        return c.json({ id: crypto.randomUUID() }, 201);
      }
      await next();
    })
    .post("/", validate("json", body), async (c) => {
      const { name, email, partnerTypes: chosen, botToken } = c.req.valid("json");
      const types = partnerTypes.filter((t) => chosen.includes(t));
      const ip = requestClientIp(c, trustedProxyHops);
      if (ip && (await overRateLimit(db, ip))) {
        console.warn(`[partnership] rate limit exceeded (ip: ${ip})`);
        return c.json(
          {
            error: {
              code: "rate_limited",
              message: "You have sent too many messages recently. Please try again later.",
            },
          },
          429,
        );
      }
      if (botCheck && !(await botCheck({ token: botToken, ip }))) {
        console.warn("[partnership] bot check failed; request discarded");
        return c.json(
          {
            error: {
              code: "verification_failed",
              message: "We could not verify that you are human. Please try again.",
            },
          },
          400,
        );
      }
      const [row] = await db
        .insert(contactMessages)
        .values({
          topic: "partnership",
          name,
          email,
          message: `Would like to be: ${types.join(", ")}`,
        })
        .returning({ id: contactMessages.id });
      if (mailer)
        void mailer.sendPartnershipAlert({ name, email, partnerTypes: types }).catch((err) => {
          console.error("[partnership] notification email failed:", err);
        });
      return c.json({ id: row!.id }, 201);
    });
