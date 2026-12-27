import { apiJson } from "../api/client";
import { capitalise } from "../lib/text";

export type DonationStatus = "pending" | "paid" | "failed" | "abandoned" | "refunded" | "disputed";
export type DonationKind = "one_off" | "recurring_first" | "recurring_renewal";

export const DONATION_STATUSES: DonationStatus[] = [
  "paid",
  "pending",
  "failed",
  "abandoned",
  "refunded",
  "disputed",
];
export const DONATION_KINDS: { value: DonationKind; label: string }[] = [
  { value: "one_off", label: "One-time" },
  { value: "recurring_first", label: "Recurring, first gift" },
  { value: "recurring_renewal", label: "Recurring, renewal" },
];
export const kindLabel = (kind: DonationKind) =>
  DONATION_KINDS.find((k) => k.value === kind)?.label ?? kind;

export interface DonationRow {
  id: string;
  reference: string;
  status: DonationStatus;
  kind: DonationKind;
  amountKobo: number;
  currency: string;
  donorName: string;
  donorEmail: string;
  anonymous: boolean;
  createdAt: string;
}

export interface DonationRecord extends DonationRow {
  feeKobo: number | null;
  channel: string | null;
  fund: string;
  note: string | null;
  planCode: string | null;
  subscriptionCode: string | null;
  customerCode: string | null;
  paystackTransactionId: string | null;
  paidAt: string | null;
  receiptSentAt: string | null;
  updatedAt: string;
}

export interface DonationFilters {
  q: string;
  status: DonationStatus | "";
  kind: DonationKind | "";
  from: string;
  to: string;
}

export interface DonationPage {
  items: DonationRow[];
  total: number;
  /** Money received across every donation matching the filters, in kobo. */
  paidKobo: number;
}

export function listDonations(
  filters: DonationFilters,
  page: number,
  pageSize: number,
  signal?: AbortSignal,
) {
  const params = new URLSearchParams();
  if (filters.q.trim()) params.set("q", filters.q.trim());
  for (const key of ["status", "kind", "from", "to"] as const) {
    if (filters[key]) params.set(key, filters[key]);
  }
  params.set("limit", String(pageSize));
  params.set("offset", String((page - 1) * pageSize));
  return apiJson<DonationPage>(`/admin/donations?${params}`, { signal });
}

export const getDonation = (id: string, signal?: AbortSignal) =>
  apiJson<DonationRecord>(`/admin/donations/${encodeURIComponent(id)}`, { signal });

/** "₦5,000.00" from kobo. */
export const formatNaira = (kobo: number) =>
  new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(kobo / 100);

/** Readable names for stored values such as channels and funds; anything unlisted is title-cased. */
const LABELS: Record<string, string> = {
  bank_transfer: "Bank transfer",
  ussd: "USSD",
  qr: "QR code",
  mobile_money: "Mobile money",
  eft: "EFT",
  partnership: "Partnership",
};
export const labelFor = (value: string) =>
  LABELS[value] ?? capitalise(value.replace(/[_-]+/g, " "));
