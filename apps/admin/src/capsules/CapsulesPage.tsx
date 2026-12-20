import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import {
  Badge,
  Banner,
  BulkBar,
  Button,
  ConfirmDialog,
  DataTable,
  SegmentedControl,
  SelectField,
  SkeletonRows,
  TextField,
  usePageSize,
  useToast,
} from "@kcom/ui";
import type { DataTableColumn, DataTableSort } from "@kcom/ui";
import { can } from "@kcom/permissions";
import { useAuth } from "../auth/AuthProvider";
import { CalendarPage } from "./CalendarPage";
import { ApiError } from "../api/client";
import { capsuleEditPath, deleteCapsule, restoreCapsule, useCapsules } from "./api";
import type { CapsuleStatus, CapsuleSummary } from "./api";
import { lagosDay } from "./days";

const STATUSES: CapsuleStatus[] = ["draft", "scheduled", "published"];
const DELETED = "deleted";
const noun = (n: number) => `${n} capsule${n === 1 ? "" : "s"}`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

type Row = CapsuleSummary & { day: string; seriesTitle: string };

type View = "list" | "calendar";
const VIEWS = [
  { value: "list", label: "List" },
  { value: "calendar", label: "Calendar" },
] as const;

/** Capsules as a list or a month calendar, chosen by `?view=`. */
export function CapsulesPage() {
  const [params, setParams] = useSearchParams();
  const view: View = params.get("view") === "calendar" ? "calendar" : "list";
  const setView = (next: View) => {
    const nextParams = new URLSearchParams(params);
    if (next === "calendar") nextParams.set("view", "calendar");
    else nextParams.delete("view");
    setParams(nextParams);
  };
  return (
    <section className="kc-capsules">
      <header className="kc-capsules__head">
        <h1>Capsules</h1>
        <SegmentedControl label="Capsule view" options={VIEWS} value={view} onChange={setView} />
        <Link className="kc-btn kc-btn--primary" to="/capsules/new">
          New capsule
        </Link>
      </header>
      {view === "calendar" ? <CalendarPage /> : <CapsulesList />}
    </section>
  );
}

/** Searchable, filterable list of every capsule. Dates are Africa/Lagos days. */
function CapsulesList() {
  const [status, setStatus] = useState("");
  // "Deleted" is a view of its own: those capsules come from a separate request.
  const showDeleted = status === DELETED;
  const { capsules, series, state, reload } = useCapsules(undefined, showDeleted);
  const navigate = useNavigate();
  const { user } = useAuth();
  const { toast } = useToast();
  const canWrite = !!user && can(user.role, "content:write");
  const [selected, setSelected] = useState<ReadonlySet<string | number>>(new Set());
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const [seriesId, setSeriesId] = useState("");
  const [date, setDate] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = usePageSize("capsules");
  const [sort, setSort] = useState<DataTableSort | null>({ key: "day", direction: "descending" });

  const rows = useMemo(() => {
    const titles = new Map(series.map((s) => [s.id, s.title]));
    const needle = q.trim().toLowerCase();
    const out: Row[] = capsules
      .map((c) => ({
        ...c,
        day: lagosDay(c.publishAt),
        seriesTitle: c.seriesId ? (titles.get(c.seriesId) ?? "") : "",
      }))
      .filter(
        (c) =>
          (!needle || c.title.toLowerCase().includes(needle)) &&
          (!status || showDeleted || c.status === status) &&
          (!seriesId || c.seriesId === seriesId) &&
          (!date || c.day === date),
      );
    const key = (sort?.key ?? "day") as "title" | "status" | "day" | "seriesTitle";
    const factor = sort?.direction === "ascending" ? 1 : -1;
    // Status sorts in workflow order (draft, scheduled, published), not alphabetically.
    const value = (r: Row) => (key === "status" ? String(STATUSES.indexOf(r.status)) : r[key]);
    return out.sort((a, b) => value(a).localeCompare(value(b)) * factor);
  }, [capsules, series, q, status, showDeleted, seriesId, date, sort]);

  // A selection belongs to the rows on screen, so it ends when they change.
  useEffect(() => setSelected(new Set()), [q, status, seriesId, date, page, pageSize, sort]);
  const selectedRows = rows.filter((r) => selected.has(r.id));

  const onDelete = async () => {
    setBusy(true);
    const results = await Promise.allSettled(selectedRows.map((r) => deleteCapsule(r.id)));
    const failed = results.filter((r) => r.status === "rejected").length;
    const done = results.length - failed;
    if (done > 0) toast({ variant: "success", title: `Deleted ${noun(done)}` });
    if (failed > 0)
      toast({
        variant: "error",
        title: `Couldn’t delete ${noun(failed)}`,
        description: "Try again.",
      });
    setBusy(false);
    setConfirming(false);
    setSelected(new Set());
    reload();
  };

  const onRestore = async () => {
    setBusy(true);
    const results = await Promise.allSettled(selectedRows.map((r) => restoreCapsule(r.id)));
    const failures = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    const done = results.length - failures.length;
    if (done > 0) toast({ variant: "success", title: `Restored ${noun(done)}` });
    if (failures.length > 0) {
      const reason = failures[0]!.reason;
      toast({
        variant: "error",
        title: `Couldn’t restore ${noun(failures.length)}`,
        description:
          reason instanceof ApiError && reason.status === 409 ? reason.message : "Try again.",
      });
    }
    setBusy(false);
    setSelected(new Set());
    reload();
  };

  const filter =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      setPage(1);
    };

  const columns: DataTableColumn<Row>[] = [
    { key: "title", header: "Title", sortable: true },
    {
      key: "seriesTitle",
      header: "Series",
      sortable: true,
      hideOnPhone: true,
      render: (r) =>
        r.seriesTitle ? `${r.seriesTitle}${r.partNumber ? ` · Part ${r.partNumber}` : ""}` : "—",
    },
    {
      key: "status",
      header: "Status",
      sortable: true,
      render: (r) => <Badge variant={r.status}>{cap(r.status)}</Badge>,
    },
    { key: "day", header: "Date (WAT)", sortable: true, hideOnPhone: true },
  ];

  return (
    <>
      <form className="kc-capsules__filters" role="search" onSubmit={(e) => e.preventDefault()}>
        <TextField
          size="sm"
          label="Search"
          type="search"
          placeholder="Title"
          value={q}
          onChange={(e) => filter(setQ)(e.target.value)}
        />
        <SelectField
          size="sm"
          label="Status"
          value={status}
          onChange={(e) => filter(setStatus)(e.target.value)}
        >
          <option value="">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {cap(s)}
            </option>
          ))}
          {canWrite && <option value={DELETED}>Deleted</option>}
        </SelectField>
        <SelectField
          size="sm"
          label="Series"
          value={seriesId}
          onChange={(e) => filter(setSeriesId)(e.target.value)}
        >
          <option value="">All series</option>
          {series.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title}
            </option>
          ))}
        </SelectField>
        <TextField
          size="sm"
          label="Date (WAT)"
          type="date"
          value={date}
          onChange={(e) => filter(setDate)(e.target.value)}
        />
      </form>
      {state === "error" ? (
        <Banner
          variant="danger"
          action={
            <Button variant="tertiary" onClick={reload}>
              Try again
            </Button>
          }
        >
          Could not load capsules.
        </Banner>
      ) : state === "loading" ? (
        <SkeletonRows label="Loading capsules" rows={6} />
      ) : (
        <>
          {selectedRows.length > 0 && (
            <BulkBar count={selectedRows.length} onClear={() => setSelected(new Set())}>
              {showDeleted ? (
                <Button variant="secondary" disabled={busy} onClick={onRestore}>
                  Restore
                </Button>
              ) : (
                <Button variant="secondary" onClick={() => setConfirming(true)}>
                  Delete
                </Button>
              )}
            </BulkBar>
          )}
          <DataTable
            caption="Capsules"
            columns={columns}
            rows={rows.slice((page - 1) * pageSize, page * pageSize)}
            getRowId={(r) => r.id}
            sort={sort}
            onSortChange={(s) => {
              setSort(s);
              setPage(1);
            }}
            scroll="contained"
            pagination={{
              page,
              pageSize,
              total: rows.length,
              onPageChange: setPage,
              onPageSizeChange: setPageSize,
            }}
            onRowClick={showDeleted ? undefined : (r) => navigate(capsuleEditPath(r.id))}
            {...(canWrite && {
              selection: {
                selected,
                onChange: setSelected,
                rowLabel: (r: Row) => `Select ${r.title}`,
              },
            })}
            emptyTitle={showDeleted ? "No deleted capsules" : "No capsules match"}
            emptyMessage={
              showDeleted
                ? "Capsules you delete appear here, and can be restored."
                : "Try a different search or filter."
            }
          />
        </>
      )}
      <ConfirmDialog
        open={confirming}
        onOpenChange={(o) => !o && !busy && setConfirming(false)}
        variant="danger"
        busy={busy}
        title={
          selectedRows.length === 1
            ? `Delete “${selectedRows[0]!.title}”?`
            : `Delete ${noun(selectedRows.length)}?`
        }
        message={`${selectedRows.length === 1 ? "It leaves" : "They leave"} the site and the lists, and ${selectedRows.length === 1 ? "its link goes" : "their links go"} to the capsule list. You can bring ${selectedRows.length === 1 ? "it" : "them"} back from the Deleted view.`}
        confirmLabel="Delete"
        onConfirm={() => void onDelete()}
      />
    </>
  );
}
