import { donationKinds, donationStatuses } from "@kcom/db/donation-values";
import type { DonationFilters } from "./api";
import { KIND_LABELS } from "./format";

export const KIND_OPTIONS = donationKinds.map((value) => ({ value, label: KIND_LABELS[value] }));

/** The status a filter menu value stands for, or "" for "all". Avoids casting the raw string. */
export const asStatusFilter = (value: string): DonationFilters["status"] =>
  donationStatuses.find((s) => s === value) ?? "";

/** The kind a filter menu value stands for, or "" for "all". */
export const asKindFilter = (value: string): DonationFilters["kind"] =>
  donationKinds.find((k) => k === value) ?? "";
