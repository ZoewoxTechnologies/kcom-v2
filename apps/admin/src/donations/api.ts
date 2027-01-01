import type { DonationKind, DonationStatus } from "@kcom/db/donation-values";
import { apiJson } from "../api/client";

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
  /** How many of the matching donations were paid. */
  paidCount: number;
}

/** Gifts paid so far in the current Lagos month. */
export const getDonationSummary = () =>
  apiJson<Pick<DonationPage, "paidKobo" | "paidCount">>("/admin/donations/summary");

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
