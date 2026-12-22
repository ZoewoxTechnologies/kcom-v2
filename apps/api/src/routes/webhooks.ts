import { Hono } from "hono";
import { and, eq, inArray, sql } from "drizzle-orm";
import { donations, paystackEvents, type CapsuleDb } from "@kcom/db";
import { abandonStaleDonations } from "../donation-sweep.js";
import { PaystackError, webhookSignatureFromHeaders, type PaystackClient } from "../paystack.js";

export type WebhookOptions = {
  /** Routes answer 404 unless true (DONATIONS_ENABLED). */
  enabled: boolean;
  /** Undefined means Paystack is not configured: the webhook answers 503. */
  paystack?: PaystackClient;
};

type PaystackEvent = {
  event?: unknown;
  data?: { id?: unknown; reference?: unknown } | null;
};

/** Statuses a successful charge may move forward from. */
const PAYABLE = ["pending", "failed", "abandoned"] as const;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** A permanent problem with an event: recorded on the event, not retried. */
class Rejected extends Error {}

async function handleChargeSuccess(db: CapsuleDb, paystack: PaystackClient, reference: string) {
  const [row] = await db.select().from(donations).where(eq(donations.reference, reference));
  if (!row) throw new Rejected(`no donation for reference ${reference}`);

  // Never trust the webhook body for money: ask Paystack.
  const tx = await paystack.verifyTransaction(reference);
  if (tx.status !== "success") throw new Rejected(`Paystack reports status ${tx.status}`);
  if (tx.amountKobo !== row.amountKobo || tx.currency !== row.currency) {
    throw new Rejected(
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
      updatedAt: sql`now()`,
    })
    .where(and(eq(donations.id, row.id), inArray(donations.status, PAYABLE)));
}

async function handleChargeFailed(db: CapsuleDb, reference: string) {
  await db
    .update(donations)
    .set({ status: "failed", updatedAt: sql`now()` })
    .where(and(eq(donations.reference, reference), eq(donations.status, "pending")));
}

export const webhookRoutes = (db: CapsuleDb, { enabled, paystack }: WebhookOptions) =>
  new Hono().post("/paystack", async (c) => {
    if (!enabled) return c.json({ error: { code: "not_found", message: "Not found." } }, 404);
    if (!paystack) {
      console.error("[webhooks] Paystack webhook received but PAYSTACK_SECRET_KEY is not set");
      return c.json({ error: { code: "unavailable", message: "Not configured." } }, 503);
    }

    // The signature covers the exact bytes Paystack sent, so read the text before any parsing.
    const raw = await c.req.text();
    if (!paystack.verifyWebhookSignature(raw, webhookSignatureFromHeaders(c.req.raw.headers))) {
      return c.json({ error: { code: "invalid_signature", message: "Invalid signature." } }, 401);
    }

    let payload: PaystackEvent;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!isRecord(parsed)) throw new Error("not an object");
      payload = parsed;
    } catch {
      return c.json({ error: { code: "invalid_body", message: "Invalid body." } }, 400);
    }
    const type = typeof payload.event === "string" ? payload.event : "unknown";
    const reference = typeof payload.data?.reference === "string" ? payload.data.reference : null;
    const eventId =
      typeof payload.data?.id === "string" || typeof payload.data?.id === "number"
        ? String(payload.data.id)
        : (reference ?? "");
    const dedupeKey = `${type}:${eventId}`;

    await db
      .insert(paystackEvents)
      .values({ dedupeKey, type, reference, payload: payload as Record<string, unknown> })
      .onConflictDoNothing({ target: paystackEvents.dedupeKey });
    const [event] = await db
      .select()
      .from(paystackEvents)
      .where(eq(paystackEvents.dedupeKey, dedupeKey));
    // A retry of an event we already handled; one that errored last time is processed again.
    if (event?.processedAt) return c.json({ received: true, duplicate: true });

    let error: string | null = null;
    try {
      if (type === "charge.success" && reference) {
        await handleChargeSuccess(db, paystack, reference);
      } else if (type === "charge.failed" && reference) {
        await handleChargeFailed(db, reference);
      }
      await abandonStaleDonations(db);
    } catch (err) {
      if (err instanceof Rejected) {
        error = err.message;
      } else {
        // Transient (Paystack down, database error): record it and let Paystack retry.
        const message =
          err instanceof PaystackError || err instanceof Error ? err.message : "error";
        console.error("[webhooks] Paystack event failed:", message);
        await db
          .update(paystackEvents)
          .set({ error: message })
          .where(eq(paystackEvents.dedupeKey, dedupeKey));
        return c.json({ error: { code: "processing_failed", message: "Try again." } }, 500);
      }
    }
    await db
      .update(paystackEvents)
      .set({ processedAt: sql`now()`, error })
      .where(eq(paystackEvents.dedupeKey, dedupeKey));
    return c.json({ received: true });
  });
