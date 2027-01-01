import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Banner, Button, DataTable, SkeletonRows, usePageSize } from "@kcom/ui";
import { SEARCH_DELAY_MS, useDebouncedValue } from "../lib/useDebouncedValue";
import { listDonations, type DonationFilters, type DonationPage } from "./api";
import { donationColumns } from "./donationColumns";
import { DonationFilterBar } from "./DonationFilterBar";
import { formatNaira } from "./format";

const NO_FACETS: Omit<DonationFilters, "q"> = { status: "", kind: "", from: "", to: "" };

/** Donation list: filter by status, kind and date, search by donor or reference, open one. */
export function DonationsPage() {
  const navigate = useNavigate();
  const [searchText, setSearchText] = useState("");
  const query = useDebouncedValue(searchText.trim(), SEARCH_DELAY_MS);
  const [facets, setFacets] = useState(NO_FACETS);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = usePageSize("donations");
  const [data, setData] = useState<DonationPage | null>(null);
  const [failed, setFailed] = useState(false);
  const inFlight = useRef<AbortController | null>(null);

  const filters: DonationFilters = { q: query, ...facets };
  const active = Object.values(filters).some((v) => v !== "");

  // A new search starts again from the first page.
  useEffect(() => setPage(1), [query]);

  const { q, status, kind, from, to } = filters;
  const load = useCallback(async () => {
    inFlight.current?.abort();
    const controller = new AbortController();
    inFlight.current = controller;
    try {
      setData(
        await listDonations({ q, status, kind, from, to }, page, pageSize, controller.signal),
      );
      setFailed(false);
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    }
  }, [q, status, kind, from, to, page, pageSize]);
  useEffect(() => {
    void load();
    return () => inFlight.current?.abort();
  }, [load]);

  const changeFilters = (patch: Partial<typeof NO_FACETS>) => {
    setFacets((f) => ({ ...f, ...patch }));
    setPage(1);
  };

  return (
    <section className="kc-donations">
      <header className="kc-donations__head">
        <h1>Donations</h1>
        {data && (
          <p className="kc-donations__total">
            <strong>{formatNaira(data.paidKobo)}</strong> from {data.paidCount} paid{" "}
            {data.paidCount === 1 ? "gift" : "gifts"}
          </p>
        )}
      </header>
      <DonationFilterBar
        searchText={searchText}
        onSearchText={setSearchText}
        filters={filters}
        onChange={changeFilters}
        active={active}
        onClear={() => {
          setSearchText("");
          setFacets(NO_FACETS);
          setPage(1);
        }}
      />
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
          columns={donationColumns}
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
          emptyTitle={active ? "No donations match" : "No donations yet"}
          emptyMessage={
            active
              ? "Try a different search or filter."
              : "Gifts made through the site appear here."
          }
        />
      )}
    </section>
  );
}
