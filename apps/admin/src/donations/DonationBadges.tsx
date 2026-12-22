import { Badge } from "@kcom/ui";
import type { BadgeVariant } from "@kcom/ui";
import type { DonationStatus } from "./api";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Donation statuses drawn with the shared status badges; the label always names the status. */
const variants: Record<DonationStatus, BadgeVariant> = {
  paid: "confirmed",
  pending: "pending",
  failed: "missing",
  abandoned: "unsubscribed",
  refunded: "refunded",
  disputed: "disputed",
};

export const DonationStatusBadge = ({ status }: { status: DonationStatus }) => (
  <Badge variant={variants[status]}>{cap(status)}</Badge>
);

/** Marks a gift whose donor asked to be hidden from public display. */
export const AnonymousBadge = () => <Badge variant="info">Anonymous</Badge>;
