import { beforeEach, describe, expect, it, vi } from "vitest";
import { donations } from "@kcom/db";
import { createTestDb } from "@kcom/db/test-db";
import { createApp, type AppOptions } from "./app.js";
import { PaystackError, type PaystackClient } from "./paystack.js";

const ok = { amountNaira: 5000, name: "Grace", email: "grace@example.org" };

let db: Awaited<ReturnType<typeof createTestDb>>;
let initialize: ReturnType<typeof vi.fn>;
let paystack: PaystackClient;
beforeEach(async () => {
  db = await createTestDb();
  initialize = vi.fn().mockResolvedValue({
    authorizationUrl: "https://checkout.paystack.com/abc",
    accessCode: "abc",
    reference: "echo",
  });
  paystack = { initializeTransaction: initialize } as unknown as PaystackClient;
});

const appWith = (opts: NonNullable<AppOptions["donations"]> = {}) =>
  createApp(db, {
    corsOrigins: ["http://web.test"],
    signup: { webUrl: "http://site.test/" },
    donations: { enabled: true, paystack, ...opts },
  });
const post = (app: ReturnType<typeof createApp>, body: unknown, ip = "203.0.113.5") =>
  app.request("/donations/start", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: "http://web.test",
      "x-forwarded-for": ip,
    },
    body: JSON.stringify(body),
  });
const errorCode = async (res: Response) =>
  ((await res.json()) as { error: { code: string } }).error.code;

describe("POST /donations/start", () => {
  it("stores a pending row, converts naira to kobo and returns the Paystack details", async () => {
    const res = await post(appWith(), ok);
    expect(res.status).toBe(201);
    const json = (await res.json()) as {
      reference: string;
      authorizationUrl: string;
      accessCode: string;
    };
    expect(json.authorizationUrl).toBe("https://checkout.paystack.com/abc");
    expect(json.accessCode).toBe("abc");
    const [row] = await db.select().from(donations);
    expect(row).toMatchObject({
      reference: json.reference,
      status: "pending",
      amountKobo: 500_000,
      donorName: "Grace",
      donorEmail: "grace@example.org",
      anonymous: false,
      kind: "one_off",
      fund: "partnership",
    });
    expect(initialize).toHaveBeenCalledWith({
      email: "grace@example.org",
      amountKobo: 500_000,
      reference: json.reference,
      metadata: { donationId: row!.id, fund: "partnership" },
      callbackUrl: "http://site.test/give/thank-you",
    });
  });

  it("keeps name and email for anonymous gifts", async () => {
    await post(appWith(), { ...ok, anonymous: true });
    const [row] = await db.select().from(donations);
    expect(row).toMatchObject({
      anonymous: true,
      donorName: "Grace",
      donorEmail: "grace@example.org",
    });
  });

  it.each([
    ["below the minimum", { ...ok, amountNaira: 999 }],
    ["fractional naira", { ...ok, amountNaira: 1000.5 }],
    ["a string amount", { ...ok, amountNaira: "5000" }],
    ["a client-sent kobo amount", { ...ok, amountKobo: 1 }],
    ["a missing name", { ...ok, name: " " }],
    ["a bad email", { ...ok, email: "nope" }],
  ])("rejects %s with 400 and stores nothing", async (_n, body) => {
    const res = await post(appWith(), body);
    expect(res.status).toBe(400);
    expect(await db.select().from(donations)).toHaveLength(0);
    expect(initialize).not.toHaveBeenCalled();
  });

  it("answers 501 for monthly gifts without storing anything", async () => {
    const res = await post(appWith(), { ...ok, frequency: "monthly" });
    expect(res.status).toBe(501);
    expect(await db.select().from(donations)).toHaveLength(0);
    expect(initialize).not.toHaveBeenCalled();
  });

  it("is a 404 when donations are disabled", async () => {
    const res = await post(appWith({ enabled: false }), ok);
    expect(res.status).toBe(404);
    expect(initialize).not.toHaveBeenCalled();
  });

  it("is a 503 when enabled without a Paystack client", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const app = createApp(db, { donations: { enabled: true, paystack: undefined } });
    const prev = process.env.PAYSTACK_SECRET_KEY;
    delete process.env.PAYSTACK_SECRET_KEY;
    try {
      const res = await post(app, ok);
      expect(res.status).toBe(503);
    } finally {
      if (prev !== undefined) process.env.PAYSTACK_SECRET_KEY = prev;
    }
  });

  it("rejects with 400 when the bot check fails", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const botCheck = vi.fn().mockResolvedValue(false);
    const res = await post(appWith({ botCheck }), { ...ok, botToken: "t" });
    expect(res.status).toBe(400);
    expect(await errorCode(res)).toBe("verification_failed");
    expect(botCheck).toHaveBeenCalledWith({ token: "t", ip: "203.0.113.5" });
    expect(await db.select().from(donations)).toHaveLength(0);
  });

  it("warns and skips the rate limit when there is no client IP", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const res = await appWith().request("/donations/start", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://web.test" },
      body: JSON.stringify(ok),
    });
    expect(res.status).toBe(201);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("no client IP"));
  });

  it("rate limits per IP", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const app = appWith();
    for (let i = 0; i < 10; i++) expect((await post(app, ok)).status).toBe(201);
    const res = await post(app, ok);
    expect(res.status).toBe(429);
    expect(await errorCode(res)).toBe("rate_limited");
    expect((await post(app, ok, "203.0.113.99")).status).toBe(201);
  });

  it("marks the row failed and answers 502 when Paystack errors", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    initialize.mockRejectedValue(new PaystackError("boom", 500));
    const res = await post(appWith(), ok);
    expect(res.status).toBe(502);
    expect(await errorCode(res)).toBe("payment_unavailable");
    const [row] = await db.select().from(donations);
    expect(row!.status).toBe("failed");
  });
});
