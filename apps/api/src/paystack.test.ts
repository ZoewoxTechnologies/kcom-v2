import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import {
  PaystackError,
  createPaystackClient,
  paystackFromEnv,
  verifyPaystackSignature,
  webhookSignatureFromHeaders,
} from "./paystack.js";

const KEY = "sk_test_dummy";
const sign = (body: string, key = KEY) => createHmac("sha512", key).update(body).digest("hex");

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function mockFetch(res: Response | Error) {
  return vi.fn<typeof fetch>(async () => {
    if (res instanceof Error) throw res;
    return res;
  });
}

describe("initializeTransaction", () => {
  const input = {
    email: "a@b.org",
    amountKobo: 100_000,
    reference: "ref_1",
    metadata: { fund: "partnership" },
  };

  it("posts kobo, reference, plan and metadata with the bearer key", async () => {
    const fetcher = mockFetch(
      json({
        status: true,
        message: "ok",
        data: { authorization_url: "https://pay/x", access_code: "ac", reference: "ref_1" },
      }),
    );
    const out = await createPaystackClient(KEY, fetcher).initializeTransaction({
      ...input,
      plan: "PLN_1",
    });
    expect(out).toEqual({
      authorizationUrl: "https://pay/x",
      accessCode: "ac",
      reference: "ref_1",
    });
    const [url, init] = fetcher.mock.calls[0]!;
    expect(url).toBe("https://api.paystack.co/transaction/initialize");
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("authorization")).toBe(`Bearer ${KEY}`);
    expect(new Headers(init?.headers).get("content-type")).toBe("application/json");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(init?.body as string)).toEqual({
      email: "a@b.org",
      amount: 100_000,
      currency: "NGN",
      reference: "ref_1",
      plan: "PLN_1",
      metadata: { fund: "partnership" },
    });
  });

  it("omits plan when not given", async () => {
    const fetcher = mockFetch(
      json({
        status: true,
        data: { authorization_url: "u", access_code: "a", reference: "ref_1" },
      }),
    );
    await createPaystackClient(KEY, fetcher).initializeTransaction(input);
    expect(JSON.parse(fetcher.mock.calls[0]![1]?.body as string)).not.toHaveProperty("plan");
  });

  it.each([0, -5, 10.5, Number.NaN])(
    "rejects amount %s without calling Paystack",
    async (amountKobo) => {
      const fetcher = mockFetch(json({}));
      await expect(
        createPaystackClient(KEY, fetcher).initializeTransaction({ ...input, amountKobo }),
      ).rejects.toThrow(PaystackError);
      expect(fetcher).not.toHaveBeenCalled();
    },
  );

  it("surfaces Paystack's message on an API error", async () => {
    const fetcher = mockFetch(
      json({ status: false, message: "Duplicate Transaction Reference" }, 400),
    );
    await expect(
      createPaystackClient(KEY, fetcher).initializeTransaction(input),
    ).rejects.toMatchObject({
      message: "Duplicate Transaction Reference",
      status: 400,
    });
  });

  it("turns a request timeout into a PaystackError", async () => {
    const fetcher = mockFetch(
      new DOMException("The operation was aborted due to timeout", "TimeoutError"),
    );
    await expect(createPaystackClient(KEY, fetcher).initializeTransaction(input)).rejects.toThrow(
      /timed out after 10s/,
    );
  });

  it("wraps network failures", async () => {
    const fetcher = mockFetch(new Error("offline"));
    await expect(createPaystackClient(KEY, fetcher).initializeTransaction(input)).rejects.toThrow(
      /offline/,
    );
  });
});

describe("verifyTransaction", () => {
  it("maps the response and encodes the reference", async () => {
    const fetcher = mockFetch(
      json({
        status: true,
        data: {
          status: "success",
          amount: 250_000,
          currency: "NGN",
          reference: "a/b",
          paid_at: "2026-01-01T00:00:00Z",
          id: 4099260516,
          fees: 1500,
          channel: "card",
          customer: { email: "a@b.org", customer_code: "CUS_abc" },
          plan: { plan_code: "PLN_1" },
          metadata: { fund: "partnership" },
        },
      }),
    );
    const out = await createPaystackClient(KEY, fetcher).verifyTransaction("a/b");
    expect(fetcher.mock.calls[0]![0]).toBe("https://api.paystack.co/transaction/verify/a%2Fb");
    expect(out).toEqual({
      status: "success",
      amountKobo: 250_000,
      currency: "NGN",
      reference: "a/b",
      paidAt: "2026-01-01T00:00:00Z",
      customerEmail: "a@b.org",
      customerCode: "CUS_abc",
      transactionId: "4099260516",
      feeKobo: 1500,
      channel: "card",
      planCode: "PLN_1",
      metadata: { fund: "partnership" },
    });
  });

  it("returns nulls for absent optional fields", async () => {
    const fetcher = mockFetch(
      json({
        status: true,
        data: {
          status: "abandoned",
          amount: 1,
          currency: "NGN",
          reference: "r",
          customer: { email: "e", customer_code: "CUS_e" },
          id: 7,
          metadata: "",
        },
      }),
    );
    const out = await createPaystackClient(KEY, fetcher).verifyTransaction("r");
    expect(out).toMatchObject({
      paidAt: null,
      planCode: null,
      metadata: null,
      transactionId: "7",
      feeKobo: 0,
      channel: "",
    });
  });

  it("throws on not found", async () => {
    const fetcher = mockFetch(
      json({ status: false, message: "Transaction reference not found" }, 404),
    );
    await expect(createPaystackClient(KEY, fetcher).verifyTransaction("x")).rejects.toMatchObject({
      status: 404,
    });
  });

  it("throws on a non-JSON error body", async () => {
    const fetcher = mockFetch(new Response("bad gateway", { status: 502 }));
    await expect(createPaystackClient(KEY, fetcher).verifyTransaction("x")).rejects.toMatchObject({
      status: 502,
    });
  });
});

describe("webhook signature", () => {
  const body = '{"event":"charge.success"}';

  it("accepts a valid signature", () => {
    expect(verifyPaystackSignature(KEY, body, sign(body))).toBe(true);
    expect(
      createPaystackClient(KEY, mockFetch(json({}))).verifyWebhookSignature(
        body,
        sign(body).toUpperCase(),
      ),
    ).toBe(true);
  });

  it("rejects a tampered body, wrong key, missing, short and non-hex signatures", () => {
    expect(verifyPaystackSignature(KEY, body + " ", sign(body))).toBe(false);
    expect(verifyPaystackSignature(KEY, body, sign(body, "sk_test_other"))).toBe(false);
    expect(verifyPaystackSignature(KEY, body, null)).toBe(false);
    expect(verifyPaystackSignature(KEY, body, "")).toBe(false);
    expect(verifyPaystackSignature(KEY, body, sign(body).slice(0, 64))).toBe(false);
    expect(verifyPaystackSignature(KEY, body, "zz".repeat(64))).toBe(false);
    expect(verifyPaystackSignature("", body, sign(body, ""))).toBe(false);
  });

  it("reads either header, preferring x-paystack-signature", () => {
    expect(webhookSignatureFromHeaders(new Headers({ "x-paystack-signature": "old" }))).toBe("old");
    expect(webhookSignatureFromHeaders(new Headers({ "Paystack-Signature": "new" }))).toBe("new");
    expect(
      webhookSignatureFromHeaders(
        new Headers({ "x-paystack-signature": "old", "paystack-signature": "new" }),
      ),
    ).toBe("old");
    expect(webhookSignatureFromHeaders(new Headers())).toBeNull();
  });
});

describe("test mode and env", () => {
  it("derives test mode from the key prefix", () => {
    expect(createPaystackClient("sk_test_x", mockFetch(json({}))).testMode).toBe(true);
    expect(createPaystackClient("sk_live_x", mockFetch(json({}))).testMode).toBe(false);
  });

  it("builds a client only when PAYSTACK_SECRET_KEY is set", () => {
    expect(paystackFromEnv({})).toBeUndefined();
    expect(paystackFromEnv({ PAYSTACK_SECRET_KEY: "" })).toBeUndefined();
    expect(paystackFromEnv({ PAYSTACK_SECRET_KEY: "sk_test_x" })?.testMode).toBe(true);
  });
});
