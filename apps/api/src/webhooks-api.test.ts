import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { donations, paystackEvents } from "@kcom/db";
import { createTestDb } from "@kcom/db/test-db";
import { createApp, type AppOptions } from "./app.js";
import {
  PaystackError,
  verifyPaystackSignature,
  type PaystackClient,
  type VerifiedTransaction,
} from "./paystack.js";

const SECRET = "sk_test_secret";
const REF = `kcom_${"a".repeat(32)}`;

let db: Awaited<ReturnType<typeof createTestDb>>;
let verify: ReturnType<typeof vi.fn>;
let paystack: PaystackClient;

const verified = (over: Partial<VerifiedTransaction> = {}): VerifiedTransaction => ({
  status: "success",
  amountKobo: 500_000,
  currency: "NGN",
  reference: REF,
  paidAt: "2026-12-21T10:00:00.000Z",
  customerEmail: "grace@example.org",
  customerCode: "CUS_123",
  transactionId: "987",
  feeKobo: 7_500,
  channel: "card",
  planCode: null,
  metadata: null,
  ...over,
});

beforeEach(async () => {
  db = await createTestDb();
  verify = vi.fn().mockResolvedValue(verified());
  paystack = {
    verifyTransaction: verify,
    verifyWebhookSignature: (raw: string, sig: string | null | undefined) =>
      verifyPaystackSignature(SECRET, raw, sig),
  } as unknown as PaystackClient;
  await db.insert(donations).values({
    reference: REF,
    amountKobo: 500_000,
    donorName: "Grace",
    donorEmail: "grace@example.org",
  });
});

const appWith = (opts: NonNullable<AppOptions["donations"]> = {}) =>
  createApp(db, {
    corsOrigins: ["http://web.test"],
    donations: { enabled: true, paystack, ...opts },
  });

const sign = (raw: string) => createHmac("sha512", SECRET).update(raw).digest("hex");
const deliver = (
  app: ReturnType<typeof createApp>,
  event: unknown,
  signature: string | null = null,
) => {
  const raw = typeof event === "string" ? event : JSON.stringify(event);
  return app.request("/webhooks/paystack", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-paystack-signature": signature ?? sign(raw),
    },
    body: raw,
  });
};
const success = (id = 987) => ({ event: "charge.success", data: { id, reference: REF } });
const row = async () => (await db.select().from(donations).where(eq(donations.reference, REF)))[0]!;

describe("POST /webhooks/paystack", () => {
  it("is 404 when donations are disabled", async () => {
    expect((await deliver(appWith({ enabled: false }), success())).status).toBe(404);
  });

  it("is 503 when Paystack is not configured", async () => {
    vi.stubEnv("PAYSTACK_SECRET_KEY", "");
    const app = createApp(db, { corsOrigins: [], donations: { enabled: true } });
    expect((await deliver(app, success())).status).toBe(503);
    vi.unstubAllEnvs();
  });

  it("rejects a bad or missing signature without touching the database", async () => {
    const app = appWith();
    expect((await deliver(app, success(), "0".repeat(128))).status).toBe(401);
    const res = await app.request("/webhooks/paystack", {
      method: "POST",
      body: JSON.stringify(success()),
    });
    expect(res.status).toBe(401);
    expect(await db.select().from(paystackEvents)).toHaveLength(0);
    expect(verify).not.toHaveBeenCalled();
  });

  it("refuses an oversized body with 413 and stores no event", async () => {
    const big = JSON.stringify({
      event: "charge.success",
      data: { id: 1, pad: "x".repeat(70_000) },
    });
    const res = await deliver(appWith(), big);
    expect(res.status).toBe(413);
    expect(await db.select().from(paystackEvents)).toHaveLength(0);
    expect(verify).not.toHaveBeenCalled();
  });

  it("verifies the signature against the raw body, not re-serialized JSON", async () => {
    const raw = `{ "event" :  "charge.success",\n "data": {"id": 987, "reference": "${REF}"} }`;
    expect((await deliver(appWith(), raw)).status).toBe(200);
    expect((await row()).status).toBe("paid");
  });

  it("marks the gift paid from the verified transaction", async () => {
    expect((await deliver(appWith(), success())).status).toBe(200);
    expect(verify).toHaveBeenCalledWith(REF);
    expect(await row()).toMatchObject({
      status: "paid",
      paystackTransactionId: "987",
      feeKobo: 7_500,
      channel: "card",
      customerCode: "CUS_123",
    });
    expect((await row()).paidAt?.toISOString()).toBe("2026-12-21T10:00:00.000Z");
    const [event] = await db.select().from(paystackEvents);
    expect(event).toMatchObject({ type: "charge.success", reference: REF });
    expect(event!.processedAt).not.toBeNull();
    expect(event!.error).toBeNull();
  });

  it("ignores a duplicate delivery", async () => {
    const app = appWith();
    await deliver(app, success());
    const res = await deliver(app, success());
    expect(await res.json()).toMatchObject({ duplicate: true });
    expect(verify).toHaveBeenCalledTimes(1);
    expect(await db.select().from(paystackEvents)).toHaveLength(1);
  });

  it("does not mark paid when the amount differs", async () => {
    verify.mockResolvedValue(verified({ amountKobo: 100 }));
    expect((await deliver(appWith(), success())).status).toBe(200);
    expect((await row()).status).toBe("pending");
    const [event] = await db.select().from(paystackEvents);
    expect(event!.error).toMatch(/amount mismatch/);
  });

  it("does not mark paid when the currency differs", async () => {
    verify.mockResolvedValue(verified({ currency: "USD" }));
    await deliver(appWith(), success());
    expect((await row()).status).toBe("pending");
  });

  it("does not mark paid when Paystack says the charge failed, and does not retry", async () => {
    verify.mockResolvedValue(verified({ status: "failed" }));
    expect((await deliver(appWith(), success())).status).toBe(200);
    expect((await row()).status).toBe("pending");
    const [event] = await db.select().from(paystackEvents);
    expect(event!.error).toMatch(/status failed/);
    expect(event!.processedAt).not.toBeNull();
  });

  it.each(["pending", "abandoned"])(
    "answers 500 while Paystack still reports %s, then marks paid on the retry",
    async (status) => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      verify.mockResolvedValueOnce(verified({ status })).mockResolvedValueOnce(verified());
      const app = appWith();
      expect((await deliver(app, success())).status).toBe(500);
      expect((await row()).status).toBe("pending");
      expect((await db.select().from(paystackEvents))[0]!.processedAt).toBeNull();
      expect((await deliver(app, success())).status).toBe(200);
      expect((await row()).status).toBe("paid");
    },
  );

  it("records an unknown reference and answers 200", async () => {
    const res = await deliver(appWith(), {
      event: "charge.success",
      data: { id: 1, reference: "x" },
    });
    expect(res.status).toBe(200);
    const [event] = await db.select().from(paystackEvents);
    expect(event!.error).toMatch(/no donation/);
  });

  it("answers 500 when verify fails, then succeeds on Paystack's retry", async () => {
    verify.mockRejectedValueOnce(new PaystackError("down", 502));
    const app = appWith();
    expect((await deliver(app, success())).status).toBe(500);
    expect((await row()).status).toBe("pending");
    expect((await db.select().from(paystackEvents))[0]!.processedAt).toBeNull();
    expect((await deliver(app, success())).status).toBe(200);
    expect((await row()).status).toBe("paid");
    const [event] = await db.select().from(paystackEvents);
    expect(event!.error).toBeNull();
  });

  it("moves status forward only", async () => {
    await db.update(donations).set({ status: "refunded" }).where(eq(donations.reference, REF));
    await deliver(appWith(), success());
    expect((await row()).status).toBe("refunded");
  });

  it("marks a pending gift failed on charge.failed, but never a paid one", async () => {
    const app = appWith();
    await deliver(app, { event: "charge.failed", data: { id: 5, reference: REF } });
    expect((await row()).status).toBe("failed");
    await db.update(donations).set({ status: "paid" }).where(eq(donations.reference, REF));
    await deliver(app, { event: "charge.failed", data: { id: 6, reference: REF } });
    expect((await row()).status).toBe("paid");
  });

  it("abandons stale pending gifts while handling any event", async () => {
    await db.insert(donations).values({
      reference: "kcom_old",
      amountKobo: 100_000,
      donorName: "Old",
      donorEmail: "old@example.org",
      createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000),
    });
    await deliver(appWith(), { event: "transfer.success", data: { id: 2 } });
    const [old] = await db.select().from(donations).where(eq(donations.reference, "kcom_old"));
    expect(old!.status).toBe("abandoned");
    expect((await row()).status).toBe("pending");
  });

  it("tells id-less, reference-less events apart by their body", async () => {
    const app = appWith();
    await deliver(app, { event: "customeridentification.failed", data: { a: 1 } });
    await deliver(app, { event: "customeridentification.failed", data: { a: 2 } });
    await deliver(app, { event: "customeridentification.failed", data: { a: 2 } });
    expect(await db.select().from(paystackEvents)).toHaveLength(2);
  });

  it("stores events it does not act on", async () => {
    expect((await deliver(appWith(), { event: "transfer.success", data: { id: 1 } })).status).toBe(
      200,
    );
    expect((await db.select().from(paystackEvents))[0]!.type).toBe("transfer.success");
  });

  it("rejects a signed body that is not JSON", async () => {
    expect((await deliver(appWith(), "not json")).status).toBe(400);
  });
});

describe("GET /donations/:reference", () => {
  const get = (app: ReturnType<typeof createApp>, ref: string) =>
    app.request(`/donations/${ref}`, { headers: { origin: "http://web.test" } });

  it("is 404 when disabled", async () => {
    expect((await get(appWith({ enabled: false }), REF)).status).toBe(404);
  });

  it("returns only safe fields", async () => {
    const res = await get(appWith(), REF);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({
      reference: REF,
      status: "pending",
      amountKobo: 500_000,
      currency: "NGN",
      kind: "one_off",
      paidAt: null,
    });
  });

  it("rate limits polling per IP", async () => {
    const app = appWith();
    const poll = (ip: string) =>
      app.request(`/donations/${REF}`, {
        headers: { origin: "http://web.test", "x-forwarded-for": ip },
      });
    for (let i = 0; i < 120; i++) expect((await poll("203.0.113.7")).status).toBe(200);
    expect((await poll("203.0.113.7")).status).toBe(429);
    expect((await poll("203.0.113.8")).status).toBe(200);
  });

  it("warns and skips the limit when there is no client IP", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect((await get(appWith(), REF)).status).toBe(200);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("no client IP"));
  });

  it("is 404 for an unknown reference", async () => {
    expect((await get(appWith(), `kcom_${"b".repeat(32)}`)).status).toBe(404);
  });

  it("refuses a malformed reference with 400", async () => {
    for (const bad of ["nope", "kcom_abc", `kcom_${"A".repeat(32)}`, `kcom_${"a".repeat(33)}`]) {
      expect((await get(appWith(), bad)).status).toBe(400);
    }
  });

  it("marks a pending gift older than 24 hours abandoned", async () => {
    await db
      .update(donations)
      .set({ createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000) })
      .where(eq(donations.reference, REF));
    const res = await get(appWith(), REF);
    expect(((await res.json()) as { status: string }).status).toBe("abandoned");
  });

  it("leaves a recent pending gift and an old paid gift alone", async () => {
    await db
      .update(donations)
      .set({ status: "paid", createdAt: new Date(Date.now() - 48 * 60 * 60 * 1000) })
      .where(eq(donations.reference, REF));
    const res = await get(appWith(), REF);
    expect(((await res.json()) as { status: string }).status).toBe("paid");
  });
});
