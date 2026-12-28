import { donationKinds, donationStatuses } from "@kcom/db/donation-values";
import type { DonationKind, DonationStatus } from "@kcom/db/donation-values";
import { apiJson } from "../api/client";
import { capitalise } from "../lib/text";

export type { DonationKind, DonationStatus };

/** Position of each status in the filter menu; the record type makes a new status a compile error here. */
const STATUS_ORDER: Record<DonationStatus, number> = {
  paid: 0,
  pending: 1,
  failed: 2,
  abandoned: 3,
  refunded: 4,
  disputed: 5,
};
export const DONATION_STATUSES = [...donationStatuses].sort(
  (a, b) => STATUS_ORDER[a] - STATUS_ORDER[b],
);

const KIND_LABELS: Record<DonationKind, string> = {
  one_off: "One-time",
  recurring_first: "Recurring, first gift",
  recurring_renewal: "Recurring, renewal",
};
export const DONATION_KINDS = donationKinds.map((value) => ({ value, label: KIND_LABELS[value] }));
/** The status a filter menu value stands for, or "" for "all". Avoids casting the raw string. */
export const asStatusFilter = (value: string): DonationFilters["status"] =>
  DONATION_STATUSES.find((s) => s === value) ?? "";
/** The kind a filter menu value stands for, or "" for "all". */
export const asKindFilter = (value: string): DonationFilters["kind"] =>
  donationKinds.find((k) => k === value) ?? "";

export const kindLabel = (kind: DonationKind) => KIND_LABELS[kind];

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

const fromStored = (value: string) => capitalise(value.replace(/[_-]+/g, " "));

const CHANNEL_LABELS: Record<string, string> = {
  bank_transfer: "Bank transfer",
  ussd: "USSD",
  qr: "QR code",
  mobile_money: "Mobile money",
  eft: "EFT",
};
/** Readable payment channel; a channel not listed is shown title-cased. */
export const channelLabel = (channel: string) => CHANNEL_LABELS[channel] ?? fromStored(channel);

/** Readable fund name. */
export const fundLabel = (fund: string) => fromStored(fund);
