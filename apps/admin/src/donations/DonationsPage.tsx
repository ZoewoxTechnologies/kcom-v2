import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import {
  Banner,
  Button,
  DataTable,
  formatDate,
  SelectField,
  SkeletonRows,
  TextField,
  usePageSize,
} from "@kcom/ui";
import type { DataTableColumn } from "@kcom/ui";
import {
  DONATION_KINDS,
  DONATION_STATUSES,
  formatNaira,
  kindLabel,
  listDonations,
  type DonationFilters,
  type DonationPage,
  type DonationRow,
} from "./api";
import { AnonymousBadge, DonationStatusBadge } from "./DonationBadges";

const SEARCH_DELAY_MS = 300;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const NONE: DonationFilters = { q: "", status: "", kind: "", from: "", to: "" };

/** Donation list: filter by status, kind and date, search by donor or reference, open one. */
export function DonationsPage() {
  const navigate = useNavigate();
  const [input, setInput] = useState("");
  const [filters, setFilters] = useState<DonationFilters>(NONE);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = usePageSize("donations");
  const [data, setData] = useState<DonationPage | null>(null);
  const [failed, setFailed] = useState(false);
  const latest = useRef<AbortController | null>(null);

  // Typing searches after a short pause; there is no submit button.
  useEffect(() => {
    if (input === filters.q) return;
    const t = setTimeout(() => {
      setFilters((f) => ({ ...f, q: input }));
      setPage(1);
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(t);
  }, [input, filters.q]);

  const load = useCallback(async () => {
    latest.current?.abort();
    const controller = new AbortController();
    latest.current = controller;
    try {
      setData(await listDonations(filters, page, pageSize, controller.signal));
      setFailed(false);
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    }
  }, [filters, page, pageSize]);
  useEffect(() => {
    void load();
    return () => latest.current?.abort();
  }, [load]);

  const set = (patch: Partial<DonationFilters>) => {
    setFilters((f) => ({ ...f, ...patch }));
    setPage(1);
  };
  const filtered = Object.values(filters).some((v) => v.trim() !== "");

  const columns: DataTableColumn<DonationRow>[] = [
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

  return (
    <section className="kc-donations">
      <header className="kc-donations__head">
        <h1>Donations</h1>
        {data && (
          <p className="kc-donations__total">
            <strong>{formatNaira(data.paidKobo)}</strong> paid
            {filtered ? " in this view" : " in total"}
          </p>
        )}
      </header>
      <div className="kc-donations__filters" role="search">
        <TextField
          size="sm"
          label="Search"
          type="search"
          placeholder="Name, email, reference"
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <SelectField
          size="sm"
          label="Status"
          value={filters.status}
          onChange={(e) => set({ status: e.target.value as DonationFilters["status"] })}
        >
          <option value="">All statuses</option>
          {DONATION_STATUSES.map((s) => (
            <option key={s} value={s}>
              {cap(s)}
            </option>
          ))}
        </SelectField>
        <SelectField
          size="sm"
          label="Kind"
          value={filters.kind}
          onChange={(e) => set({ kind: e.target.value as DonationFilters["kind"] })}
        >
          <option value="">All kinds</option>
          {DONATION_KINDS.map((k) => (
            <option key={k.value} value={k.value}>
              {k.label}
            </option>
          ))}
        </SelectField>
        <TextField
          size="sm"
          label="From"
          type="date"
          value={filters.from}
          max={filters.to || undefined}
          onChange={(e) => set({ from: e.target.value })}
        />
        <TextField
          size="sm"
          label="To"
          type="date"
          value={filters.to}
          min={filters.from || undefined}
          onChange={(e) => set({ to: e.target.value })}
        />
        {filtered && (
          <Button
            variant="tertiary"
            onClick={() => {
              setInput("");
              setFilters(NONE);
              setPage(1);
            }}
          >
            Clear filters
          </Button>
        )}
      </div>
      {failed ? (
        <Banner
          variant="danger"
          action={
            <Button variant="tertiary" onClick={() => void load()}>
              Try again
            </Button>
          }
        >
          Could not load donations.
        </Banner>
      ) : data === null ? (
        <SkeletonRows label="Loading donations" rows={6} />
      ) : (
        <DataTable
          caption="Donations"
          columns={columns}
          rows={data.items}
          getRowId={(d) => d.id}
          onRowClick={(d) => navigate(`/donations/${d.id}`)}
          scroll="contained"
          pagination={{
            page,
            pageSize,
            total: data.total,
            onPageChange: setPage,
            onPageSizeChange: setPageSize,
          }}
          emptyTitle={filtered ? "No donations match" : "No donations yet"}
          emptyMessage={
            filtered
              ? "Try a different search or filter."
              : "Gifts made through the site appear here."
          }
        />
      )}
    </section>
  );
}
