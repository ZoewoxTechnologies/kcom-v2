import { useEffect, useState } from "react";
import { useParams } from "react-router";
import { Banner, Button, ButtonLink, DescriptionList, formatDate, SkeletonRows } from "@kcom/ui";
import type { DescriptionItem } from "@kcom/ui";
import { ApiError } from "../api/client";
import { getDonation, type DonationRecord } from "./api";
import { AnonymousBadge, DonationStatusBadge } from "./DonationBadges";
import { channelLabel, formatNaira, fundLabel, KIND_LABELS } from "./format";

const formatTimestamp = (iso: string | null) => (iso ? formatDate(iso, { time: true }) : null);

const donationDetailItems = (d: DonationRecord): DescriptionItem[] => [
  { label: "Reference", value: d.reference },
  { label: "Status", value: <DonationStatusBadge status={d.status} /> },
  { label: "Amount", value: formatNaira(d.amountKobo) },
  { label: "Paystack fee", value: d.feeKobo == null ? null : formatNaira(d.feeKobo) },
  { label: "Kind", value: KIND_LABELS[d.kind] },
  { label: "Channel", value: d.channel && channelLabel(d.channel) },
  { label: "Fund", value: fundLabel(d.fund) },
  { label: "Donor", value: d.donorName },
  { label: "Email", value: <a href={`mailto:${d.donorEmail}`}>{d.donorEmail}</a> },
  { label: "Visibility", value: d.anonymous ? <AnonymousBadge /> : "Shown by name" },
  { label: "Note", value: d.note },
  { label: "Created", value: formatTimestamp(d.createdAt) },
  { label: "Paid", value: formatTimestamp(d.paidAt) },
  { label: "Receipt sent", value: formatTimestamp(d.receiptSentAt) },
  { label: "Plan", value: d.planCode },
  { label: "Subscription", value: d.subscriptionCode },
  { label: "Customer", value: d.customerCode },
  { label: "Paystack transaction", value: d.paystackTransactionId },
];

/** One donation with everything stored about it. Refunds are made in the Paystack dashboard. */
export function DonationDetailPage() {
  const { id = "" } = useParams();
  const [donation, setDonation] = useState<DonationRecord | null>(null);
  const [error, setError] = useState<"missing" | "failed" | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setDonation(null);
    setError(null);
    getDonation(id, controller.signal).then(setDonation, (e: unknown) => {
      if (controller.signal.aborted) return;
      setError(
        e instanceof ApiError && (e.status === 404 || e.status === 400) ? "missing" : "failed",
      );
    });
    return () => controller.abort();
  }, [id, attempt]);

  return (
    <section className="kc-donations">
      <header className="kc-donations__head">
        <h1>Donation</h1>
        <ButtonLink href="/donations" variant="secondary">
          All donations
        </ButtonLink>
      </header>
      {error ? (
        <Banner
          variant="danger"
          action={
            error === "failed" ? (
              <Button variant="tertiary" onClick={() => setAttempt((n) => n + 1)}>
                Try again
              </Button>
            ) : undefined
          }
        >
          {error === "missing" ? "This donation doesn’t exist." : "Could not load this donation."}
        </Banner>
      ) : donation === null ? (
        <SkeletonRows label="Loading donation" rows={6} />
      ) : (
        <DescriptionList items={donationDetailItems(donation)} />
      )}
    </section>
  );
}
