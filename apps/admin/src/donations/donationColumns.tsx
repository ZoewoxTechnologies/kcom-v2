import { formatDate } from "@kcom/ui";
import type { DataTableColumn } from "@kcom/ui";
import { formatNaira, kindLabel, type DonationRow } from "./api";
import { AnonymousBadge, DonationStatusBadge } from "./DonationBadges";

/** Columns of the donations list; the date and kind drop out on phones. */
export const donationColumns: DataTableColumn<DonationRow>[] = [
  {
    key: "date",
    header: "Date",
    width: "9rem",
    hideOnPhone: true,
    render: (d) => formatDate(d.createdAt),
  },
  {
    key: "donor",
    header: "Donor",
    render: (d) => (
      <span className="kc-donations__donor">
        <span>
          {d.donorName}
          <span className="kc-donations__email" title={d.donorEmail}>
            {d.donorEmail}
          </span>
        </span>
        {d.anonymous && <AnonymousBadge />}
      </span>
    ),
  },
  {
    key: "amount",
    header: "Amount",
    width: "9rem",
    render: (d) => <span className="kc-donations__amount">{formatNaira(d.amountKobo)}</span>,
  },
  {
    key: "kind",
    header: "Kind",
    hideOnPhone: true,
    render: (d) => kindLabel(d.kind),
  },
  {
    key: "status",
    header: "Status",
    width: "9rem",
    render: (d) => <DonationStatusBadge status={d.status} />,
  },
];
