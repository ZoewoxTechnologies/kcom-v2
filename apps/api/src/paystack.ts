import { createHmac, timingSafeEqual } from "node:crypto";

const API_BASE_URL = "https://api.paystack.co";
const REQUEST_TIMEOUT_MS = 10_000;

/** Error from a failed Paystack call. `status` is the HTTP status when there was a response. */
export class PaystackError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "PaystackError";
  }
}

export type InitializeTransactionInput = {
  /** Donor email; Paystack requires it. */
  email: string;
  /** Amount in kobo (1 naira = 100 kobo). Ignored by Paystack when a plan is given: the plan's amount wins. */
  amountKobo: number;
  /** Our own unique reference, echoed back in webhooks and verify. */
  reference: string;
  /** Paystack plan code; makes the transaction start a subscription. */
  plan?: string;
  metadata?: Record<string, unknown>;
  /** Overrides the post-payment redirect configured on the Paystack dashboard. */
  callbackUrl?: string;
};

export type InitializedTransaction = {
  authorizationUrl: string;
  accessCode: string;
  reference: string;
};

export type VerifiedTransaction = {
  /** Paystack status, e.g. "success", "failed", "abandoned". */
  status: string;
  /** Amount charged in kobo. */
  amountKobo: number;
  currency: string;
  reference: string;
  paidAt: string | null;
  customerEmail: string;
  /** Paystack customer code, e.g. "CUS_xxx". */
  customerCode: string;
  /** Paystack's numeric transaction id, as text. */
  transactionId: string;
  /** Paystack's fee in kobo. */
  feeKobo: number;
  /** How the donor paid, e.g. "card", "bank", "ussd". */
  channel: string;
  /** Present for subscription payments. */
  planCode: string | null;
  metadata: Record<string, unknown> | null;
};

export type PaystackClient = {
  /** True when the key is a test-mode key (`sk_test_` prefix). */
  readonly testMode: boolean;
  initializeTransaction(input: InitializeTransactionInput): Promise<InitializedTransaction>;
  verifyTransaction(reference: string): Promise<VerifiedTransaction>;
  /** Checks a webhook signature against the raw request body. Never throws. */
  verifyWebhookSignature(rawBody: string, signature: string | null | undefined): boolean;
};

type Envelope<T> = { status?: boolean; message?: string; data?: T };

/** True for a Paystack test-mode secret key. */
export const isPaystackTestKey = (secretKey: string): boolean => secretKey.startsWith("sk_test_");

/**
 * The webhook signature from request headers. Paystack's `x-paystack-signature` is read first,
 * then the newer `Paystack-Signature`.
 */
export function webhookSignatureFromHeaders(headers: Pick<Headers, "get">): string | null {
  return headers.get("x-paystack-signature") ?? headers.get("paystack-signature");
}

/**
 * HMAC-SHA512 of the raw body keyed with the secret key, compared in constant time.
 * Missing, malformed or wrong-length signatures return false.
 *
 * `rawBody` must be the exact bytes Paystack sent (in Hono, `await c.req.text()`), never JSON
 * parsed and serialized again: any change in whitespace or key order breaks the signature.
 */
export function verifyPaystackSignature(
  secretKey: string,
  rawBody: string,
  signature: string | null | undefined,
): boolean {
  if (!secretKey || !signature) return false;
  const expected = createHmac("sha512", secretKey).update(rawBody).digest();
  // Only a full-length hex digest can match; Buffer.from(…, "hex") silently truncates bad input.
  if (!/^[0-9a-f]{128}$/i.test(signature)) return false;
  return timingSafeEqual(expected, Buffer.from(signature, "hex"));
}

/** A Paystack client for one secret key. `fetcher` is injectable so tests never hit the network. */
export function createPaystackClient(
  secretKey: string,
  fetcher: typeof fetch = fetch,
): PaystackClient {
  async function call<T>(path: string, init?: RequestInit): Promise<T> {
    let res: Response;
    try {
      const headers = new Headers(init?.headers);
      headers.set("authorization", `Bearer ${secretKey}`);
      if (init?.body && !headers.has("content-type"))
        headers.set("content-type", "application/json");
      res = await fetcher(`${API_BASE_URL}${path}`, {
        ...init,
        headers,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      if (err instanceof Error && err.name === "TimeoutError") {
        throw new PaystackError(`Paystack request timed out after ${REQUEST_TIMEOUT_MS / 1000}s`);
      }
      throw new PaystackError(
        `Paystack request failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
    let body: Envelope<T> | null = null;
    try {
      body = (await res.json()) as Envelope<T>;
    } catch {
      // Non-JSON body; reported below.
    }
    if (!res.ok || !body?.status || !body.data) {
      throw new PaystackError(body?.message ?? `Paystack responded with ${res.status}`, res.status);
    }
    return body.data;
  }

  return {
    testMode: isPaystackTestKey(secretKey),

    async initializeTransaction(input) {
      if (!Number.isInteger(input.amountKobo) || input.amountKobo <= 0) {
        throw new PaystackError("amountKobo must be a positive integer number of kobo");
      }
      const data = await call<{
        authorization_url: string;
        access_code: string;
        reference: string;
      }>("/transaction/initialize", {
        method: "POST",
        body: JSON.stringify({
          email: input.email,
          amount: input.amountKobo,
          currency: "NGN",
          reference: input.reference,
          ...(input.plan ? { plan: input.plan } : {}),
          ...(input.metadata ? { metadata: input.metadata } : {}),
          ...(input.callbackUrl ? { callback_url: input.callbackUrl } : {}),
        }),
      });
      return {
        authorizationUrl: data.authorization_url,
        accessCode: data.access_code,
        reference: data.reference,
      };
    },

    async verifyTransaction(reference) {
      const data = await call<{
        status: string;
        amount: number;
        currency: string;
        reference: string;
        paid_at?: string | null;
        id: number;
        fees?: number | null;
        channel?: string | null;
        customer: { email: string; customer_code: string };
        plan?: { plan_code?: string } | null;
        metadata?: unknown;
      }>(`/transaction/verify/${encodeURIComponent(reference)}`);
      const metadata =
        data.metadata && typeof data.metadata === "object"
          ? (data.metadata as Record<string, unknown>)
          : null;
      return {
        status: data.status,
        amountKobo: data.amount,
        currency: data.currency,
        reference: data.reference,
        paidAt: data.paid_at ?? null,
        customerEmail: data.customer.email,
        customerCode: data.customer.customer_code,
        transactionId: String(data.id),
        feeKobo: data.fees ?? 0,
        channel: data.channel ?? "",
        planCode: data.plan?.plan_code ?? null,
        metadata,
      };
    },

    verifyWebhookSignature: (rawBody, signature) =>
      verifyPaystackSignature(secretKey, rawBody, signature),
  };
}

/** A client from PAYSTACK_SECRET_KEY, or undefined when it is unset (giving is not configured). */
export const paystackFromEnv = (
  env: NodeJS.ProcessEnv = process.env,
  fetcher: typeof fetch = fetch,
): PaystackClient | undefined =>
  env.PAYSTACK_SECRET_KEY ? createPaystackClient(env.PAYSTACK_SECRET_KEY, fetcher) : undefined;
