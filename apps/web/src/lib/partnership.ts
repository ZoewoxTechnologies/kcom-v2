import { partnerTypes, type PartnerType } from "@kcom/db/contact-topics";
import { RATE_LIMITED, SEND_FAILED, VERIFY_FAILED, type SpamFields } from "./contact";

/** Shaped like the future settings API; replace `sampleSettings` with that fetch when it lands. */
export interface PartnershipSettings {
  bank: {
    bankName: string | null;
    accountName: string | null;
    accountNumber: string | null;
    sortOrSwift: string | null;
  };
}

export const sampleSettings: PartnershipSettings = {
  bank: {
    bankName: "Sample Bank",
    accountName: "Kingdom Capstone Outreach Ministries",
    accountNumber: "0123456789",
    sortOrSwift: null,
  },
};

export interface Row {
  label: string;
  value: string;
}

const rows = (pairs: [string, string | null][]): Row[] =>
  pairs.flatMap(([label, v]) => (v?.trim() ? [{ label, value: v.trim() }] : []));

/** Bank rows with a value; empty list means the block is hidden. */
export const bankRows = (s: PartnershipSettings): Row[] =>
  rows([
    ["Bank", s.bank.bankName],
    ["Account name", s.bank.accountName],
    ["Account number", s.bank.accountNumber],
    ["Sort / SWIFT code", s.bank.sortOrSwift],
  ]);

/** The three cards; `html` is the legacy sentence word for word, with its bold kept. */
export const ways = [
  {
    n: "One",
    title: "Prayer Partners",
    html: "Provide consistent prayer support and are active in <strong>KCOM</strong> activities and events.",
    cta: "Pray with us",
  },
  {
    n: "Two",
    title: "Prosperity Partners",
    html: "Give financial and material support on regular basis &ndash; weekly, monthly, quarterly, or annually.",
    cta: "Give regularly",
  },
  {
    n: "Three",
    title: "Project Partners",
    html: "Offer financial, technical, or advisory supports for special events or projects.",
    cta: "Support a project",
  },
] as const satisfies readonly { n: string; title: PartnerType; html: string; cta: string }[];

/** Partner types offered by the join form; the same list the API accepts. */
export { partnerTypes };

export interface PartnershipInput {
  name: string;
  email: string;
  partnerTypes: string[];
}
export type PartnershipErrors = Partial<Record<"name" | "email" | "partnerTypes", string>>;

export const TYPE_REQUIRED = "Choose at least one way to partner.";

export function validatePartnership(i: PartnershipInput): PartnershipErrors {
  const e: PartnershipErrors = {};
  if (!i.name.trim()) e.name = "Please enter your name.";
  if (!i.email.trim()) e.email = "Please enter your email address.";
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(i.email.trim()))
    e.email = "Please enter a full email address.";
  if (!i.partnerTypes.some((t) => (partnerTypes as readonly string[]).includes(t)))
    e.partnerTypes = TYPE_REQUIRED;
  return e;
}

export type PartnershipResult =
  { ok: true } | { ok: false; fieldErrors: PartnershipErrors; message: string };

/** POST the request to the API. Only a 2xx response is `ok`; everything else is a failure. */
export async function submitPartnership(
  apiUrl: string | undefined,
  input: PartnershipInput,
  spam: SpamFields = {},
  fetcher: typeof fetch = fetch,
): Promise<PartnershipResult> {
  const fail = (fieldErrors: PartnershipErrors = {}, message = SEND_FAILED): PartnershipResult => ({
    ok: false,
    fieldErrors,
    message,
  });
  if (!apiUrl) return fail();
  try {
    const res = await fetcher(`${apiUrl.replace(/\/+$/, "")}/partnership`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: input.name.trim(),
        email: input.email.trim(),
        partnerTypes: input.partnerTypes,
        ...(spam.hp_url ? { hp_url: spam.hp_url } : {}),
        ...(spam.botToken ? { botToken: spam.botToken } : {}),
      }),
    });
    if (res.ok) return { ok: true };
    if (res.status === 400) {
      const data = (await res.json().catch(() => null)) as {
        error?: { code?: string; details?: { path: string; message: string }[] };
      } | null;
      if (data?.error?.code === "verification_failed") return fail({}, VERIFY_FAILED);
      const fieldErrors: PartnershipErrors = {};
      for (const d of data?.error?.details ?? []) {
        const path = d.path.split(".")[0];
        if (path === "name" || path === "email" || path === "partnerTypes")
          fieldErrors[path] ??= d.message;
      }
      return fail(fieldErrors);
    }
    if (res.status === 429) return fail({}, RATE_LIMITED);
    return fail();
  } catch {
    return fail();
  }
}
