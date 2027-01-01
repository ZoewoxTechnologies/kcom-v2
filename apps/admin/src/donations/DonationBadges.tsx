import { Badge, Tag } from "@kcom/ui";
import type { BadgeVariant } from "@kcom/ui";
import type { DonationStatus } from "@kcom/db/donation-values";
import { capitalise } from "../lib/text";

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
  <Badge variant={variants[status]}>{capitalise(status)}</Badge>
);

/** Marks a gift whose donor asked to be hidden from public display; sized like the status badge beside it. */
export const AnonymousTag = () => <Tag size="sm">Anonymous</Tag>;
