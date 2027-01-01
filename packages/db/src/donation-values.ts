/** Single source for donation statuses and kinds: DB enums, API validation and the admin app. No imports, safe for browsers. */
export const donationStatuses = [
  "pending",
  "paid",
  "failed",
  "abandoned",
  "refunded",
  "disputed",
] as const;
export type DonationStatus = (typeof donationStatuses)[number];

export const donationKinds = ["one_off", "recurring_first", "recurring_renewal"] as const;
export type DonationKind = (typeof donationKinds)[number];
