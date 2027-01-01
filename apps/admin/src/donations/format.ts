import type { DonationKind } from "@kcom/db/donation-values";
import { capitalise } from "../lib/text";

/** "₦5,000.00" from kobo. */
export const formatNaira = (kobo: number) =>
  new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(kobo / 100);

/** "from 1 paid gift" or "from 12 paid gifts", to follow an amount of money. */
export const fromPaidGifts = (count: number) =>
  `from ${count} paid ${count === 1 ? "gift" : "gifts"}`;

/** One label per kind; the record type makes a new kind a compile error here. */
export const KIND_LABELS: Record<DonationKind, string> = {
  one_off: "One-time",
  recurring_first: "Recurring, first gift",
  recurring_renewal: "Recurring, renewal",
};

/** "bank_transfer" → "Bank transfer": underscores and dashes become spaces, first letter capitalised. */
const fromStored = (value: string) => capitalise(value.replace(/[_-]+/g, " "));

const CHANNEL_LABELS: Record<string, string> = {
  bank_transfer: "Bank transfer",
  ussd: "USSD",
  qr: "QR code",
  mobile_money: "Mobile money",
  eft: "EFT",
};
/** Readable payment channel; one not listed gets its first letter capitalised. */
export const channelLabel = (channel: string) => CHANNEL_LABELS[channel] ?? fromStored(channel);

/** Readable fund name. */
export const fundLabel = (fund: string) => fromStored(fund);
