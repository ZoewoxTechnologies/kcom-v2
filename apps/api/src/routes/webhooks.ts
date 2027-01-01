import { createHash } from "node:crypto";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { and, eq, inArray, sql } from "drizzle-orm";
import { donations, paystackEvents, type CapsuleDb } from "@kcom/db";
import { abandonStaleDonations } from "../donation-sweep.js";
import { HttpError } from "../errors.js";
import { webhookSignatureFromHeaders, type PaystackClient } from "../paystack.js";
import { requireDonationsEnabled } from "../require-donations-enabled.js";

export type WebhookOptions = {
  /** Routes answer 404 unless true (DONATIONS_ENABLED). */
  enabled: boolean;
  /** Undefined means Paystack is not configured: the webhook answers 503. */
  paystack?: PaystackClient;
};

/** The parts of a Paystack delivery we use. */
type PaystackEvent = {
  type: string;
  reference: string | null;
  /** Identifies one delivery (event type plus Paystack's id), so a retry is ignored. */
  dedupeKey: string;
  payload: Record<string, unknown>;
};

/** Paystack events are small JSON documents; anything bigger is refused unread. */
const MAX_BODY_BYTES = 64 * 1024;

/**
 * Donation statuses a confirmed payment may still move to paid. Paid, refunded and disputed gifts
 * are never overwritten. (Our "abandoned" is a gift we gave up on after 24 hours; it is not
 * Paystack's transaction status of the same name.)
 */
const CAN_BECOME_PAID = ["pending", "failed", "abandoned"] as const;

/**
 * Paystack transaction statuses that will never become success. Any other status (abandoned,
 * pending, ongoing, processing, queued) can still complete, so the event is retried instead.
 */
const NEVER_SUCCEEDS_STATUSES = ["failed", "reversed"];

/** A problem with an event that retrying cannot fix: recorded on the event, answered 200. */
class PermanentEventError extends Error {}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Reads the delivery out of the raw body; 400 when it is not a JSON object. */
function parseEvent(raw: string): PaystackEvent {
  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    throw new HttpError(400, "invalid_body", "invalid body");
  }
  if (!isRecord(payload)) throw new HttpError(400, "invalid_body", "invalid body");
  const data = isRecord(payload.data) ? payload.data : {};
  const type = typeof payload.event === "string" ? payload.event : "unknown";
  const reference = typeof data.reference === "string" ? data.reference : null;
  const id = typeof data.id === "string" || typeof data.id === "number" ? String(data.id) : "";
  // With neither an id nor a reference, the body itself tells deliveries apart.
  const identity = id || reference || createHash("sha256").update(raw).digest("hex");
  return { type, reference, dedupeKey: `${type}:${identity}`, payload };
}

/**
 * Stores the delivery, ignoring a repeat. Returns true when it was already processed; an event
 * that errored last time is stored already and processed again.
 */
async function recordEvent(db: CapsuleDb, event: PaystackEvent): Promise<boolean> {
  const { dedupeKey, type, reference, payload } = event;
  await db
    .insert(paystackEvents)
    .values({ dedupeKey, type, reference, payload })
    .onConflictDoNothing({ target: paystackEvents.dedupeKey });
  const [row] = await db
    .select({ processedAt: paystackEvents.processedAt })
    .from(paystackEvents)
    .where(eq(paystackEvents.dedupeKey, dedupeKey));
  return Boolean(row?.processedAt);
}

async function handleChargeSuccess(db: CapsuleDb, paystack: PaystackClient, reference: string) {
  const [row] = await db.select().from(donations).where(eq(donations.reference, reference));
  if (!row) throw new PermanentEventError(`no donation for reference ${reference}`);

  // Never trust the webhook body for money: ask Paystack.
  const tx = await paystack.verifyTransaction(reference);
  if (NEVER_SUCCEEDS_STATUSES.includes(tx.status)) {
    throw new PermanentEventError(`Paystack reports status ${tx.status}`);
  }
  // Not final yet: fail loudly so the event stays unprocessed and Paystack retries it.
  if (tx.status !== "success") throw new Error(`Paystack reports status ${tx.status}`);
  // We set the amount when starting the gift, so a difference means the reference was reused, the
  // Paystack plan overrode the amount, or the row was changed. Never mark such a gift paid.
  if (tx.amountKobo !== row.amountKobo || tx.currency !== row.currency) {
    throw new PermanentEventError(
      `amount mismatch: expected ${row.amountKobo} ${row.currency}, got ${tx.amountKobo} ${tx.currency}`,
    );
  }
  await db
    .update(donations)
    .set({
      status: "paid",
      paidAt: tx.paidAt ? new Date(tx.paidAt) : new Date(),
      paystackTransactionId: tx.transactionId,
      feeKobo: tx.feeKobo,
      channel: tx.channel || null,
      customerCode: tx.customerCode,
    })
    .where(and(eq(donations.id, row.id), inArray(donations.status, CAN_BECOME_PAID)));
}

async function handleChargeFailed(db: CapsuleDb, reference: string) {
  await db
    .update(donations)
    .set({ status: "failed" })
    .where(and(eq(donations.reference, reference), eq(donations.status, "pending")));
}

/**
 * Applies the event, then marks it processed. A permanent problem is kept on the event; a
 * transient one (Paystack or the database down) is kept and rethrown so Paystack retries.
 */
async function processEvent(db: CapsuleDb, paystack: PaystackClient, event: PaystackEvent) {
  const { type, reference, dedupeKey } = event;
  let error: string | null = null;
  try {
    if (type === "charge.success" && reference) {
      await handleChargeSuccess(db, paystack, reference);
    } else if (type === "charge.failed" && reference) {
      await handleChargeFailed(db, reference);
    }
    await abandonStaleDonations(db);
  } catch (err) {
    if (!(err instanceof PermanentEventError)) {
      await db
        .update(paystackEvents)
        .set({ error: err instanceof Error ? err.message : String(err) })
        .where(eq(paystackEvents.dedupeKey, dedupeKey));
      throw err;
    }
    error = err.message;
  }
  await db
    .update(paystackEvents)
    .set({ processedAt: sql`now()`, error })
    .where(eq(paystackEvents.dedupeKey, dedupeKey));
}

export const webhookRoutes = (db: CapsuleDb, { enabled, paystack }: WebhookOptions) =>
  new Hono().use(requireDonationsEnabled(enabled)).post(
    "/paystack",
    bodyLimit({
      maxSize: MAX_BODY_BYTES,
      onError: () => {
        throw new HttpError(413, "payload_too_large", "body too large");
      },
    }),
    async (c) => {
      if (!paystack) {
        console.error("[webhooks] Paystack webhook received but PAYSTACK_SECRET_KEY is not set");
        throw new HttpError(503, "unavailable", "not configured");
      }
      // The signature covers the exact bytes Paystack sent, so check it before parsing anything.
      const raw = await c.req.text();
      if (!paystack.verifyWebhookSignature(raw, webhookSignatureFromHeaders(c.req.raw.headers))) {
        throw new HttpError(401, "invalid_signature", "invalid signature");
      }
      const event = parseEvent(raw);
      if (await recordEvent(db, event)) return c.json({ received: true, duplicate: true });
      await processEvent(db, paystack, event);
      return c.json({ received: true });
    },
  );
