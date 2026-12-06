import { useCallback, useEffect, useRef, useState } from "react";
import {
  Badge,
  Banner,
  Button,
  ConfirmDialog,
  DataTable,
  IconButton,
  Menu,
  MenuItem,
  Tooltip,
  usePageSize,
  formatDate,
  SegmentedControl,
  SkeletonRows,
  TextField,
  useToast,
} from "@kcom/ui";
import type { DataTableColumn, DataTableSort } from "@kcom/ui";
import { can } from "@kcom/permissions";
import { useAuth } from "../auth/AuthProvider";
import {
  deleteSubscribers,
  exportSubscribers,
  listSubscribers,
  type SubscriberPage,
  type SubscriberRecord,
  type SubscriberSortKey,
  type SubscriberStatus,
  unsubscribeSubscribers,
} from "./api";

const SEARCH_DELAY_MS = 300;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const fmt = (n: number) => n.toLocaleString("en");

/** "14 Nov 2026", in the viewer's zone. */
export const formatJoined = (iso: string, timeZone?: string) => formatDate(iso, { timeZone });

const icon = (paths: string[]) => (
  <svg
    viewBox="0 0 24 24"
    width="20"
    height="20"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {paths.map((d) => (
      <path key={d} d={d} />
    ))}
  </svg>
);
const MORE = ["M12 5v.01", "M12 12v.01", "M12 19v.01"];
const CLOSE = ["M6 6l12 12", "M18 6L6 18"];

/** An action waiting on the confirmation dialog. */
interface Pending {
  kind: "unsubscribe" | "delete";
  rows: SubscriberRecord[];
}
const noun = (n: number) => (n === 1 ? "1 subscriber" : `${fmt(n)} subscribers`);

type StatusFilter = SubscriberStatus | "all";
const STATUSES: SubscriberStatus[] = ["confirmed", "pending", "unsubscribed"];

/**
 * Searchable, filterable subscriber list. Admins can export the current view as CSV, unsubscribe
 * people and delete them permanently, one at a time from the row menu or in bulk by checkbox.
 */
export function SubscribersPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const canExport = !!user && can(user.role, "subscribers:export");
  const canManage = !!user && can(user.role, "subscribers:manage");
  const [input, setInput] = useState("");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = usePageSize("subscribers");
  const [sort, setSort] = useState<DataTableSort | null>({
    key: "joined",
    direction: "descending",
  });
  const [data, setData] = useState<SubscriberPage | null>(null);
  const [failed, setFailed] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<string | number>>(new Set());
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const latest = useRef<AbortController | null>(null);

  // Typing searches after a short pause; there is no submit button.
  useEffect(() => {
    if (input === q) return;
    const t = setTimeout(() => {
      setQ(input);
      setPage(1);
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(t);
  }, [input, q]);

  const filters = { q, status: status === "all" ? ("" as const) : status };
  const load = useCallback(async () => {
    latest.current?.abort();
    const controller = new AbortController();
    latest.current = controller;
    try {
      const next = await listSubscribers(
        { q, status: status === "all" ? "" : status },
        page,
        pageSize,
        {
          key: (sort?.key ?? "joined") as SubscriberSortKey,
          direction: (sort?.direction ?? "descending") === "ascending" ? "asc" : "desc",
        },
        controller.signal,
      );
      setData(next);
      setFailed(false);
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    }
  }, [q, status, page, pageSize, sort]);
  useEffect(() => {
    void load();
    return () => latest.current?.abort();
  }, [load]);

  // A selection belongs to the rows on screen, so it ends when they change.
  useEffect(() => setSelected(new Set()), [q, status, page, pageSize, sort]);

  const selectedRows = (data?.items ?? []).filter((s) => selected.has(s.id));

  const onConfirm = async () => {
    if (!pending) return;
    const { kind, rows } = pending;
    // Rows that are already unsubscribed have nothing to change.
    const targets = kind === "unsubscribe" ? rows.filter((r) => r.status !== "unsubscribed") : rows;
    setBusy(true);
    setActionError(null);
    try {
      const ids = targets.map((r) => r.id);
      if (kind === "unsubscribe") await unsubscribeSubscribers(ids);
      else await deleteSubscribers(ids);
      toast({
        variant: "success",
        title: `${kind === "unsubscribe" ? "Unsubscribed" : "Deleted"} ${noun(targets.length)}`,
      });
      setSelected(new Set());
      // Counts and rows come from the server, so they always match what is stored.
      if (kind === "delete" && page > 1 && targets.length >= (data?.items.length ?? 0))
        setPage(page - 1);
      else await load();
    } catch {
      setActionError(
        `Couldn’t ${kind === "unsubscribe" ? "unsubscribe" : "delete"} ${noun(targets.length)}. Nothing was changed.`,
      );
    } finally {
      setBusy(false);
      setPending(null);
    }
  };

  const onExport = async () => {
    setExporting(true);
    try {
      await exportSubscribers(filters);
    } catch {
      toast({ variant: "error", title: "Couldn’t export subscribers", description: "Try again." });
    } finally {
      setExporting(false);
    }
  };

  const counts = data?.counts;
  const all = counts ? counts.confirmed + counts.pending + counts.unsubscribed : null;
  const label = (name: string, n: number | null | undefined) =>
    n == null ? name : `${name} ${fmt(n)}`;
  const options = [
    { value: "all", label: label("All", all) },
    ...STATUSES.map((s) => ({ value: s, label: label(cap(s), counts?.[s]) })),
  ] as const;

  const columns: DataTableColumn<SubscriberRecord>[] = [
    {
      key: "name",
      header: "Name",
      sortable: true,
      hideOnPhone: true,
      render: (s) => s.name ?? "—",
    },
    {
      key: "email",
      header: "Email",
      sortable: true,
      render: (s) => (
        <span className="kc-subscribers__email" title={s.email}>
          {s.email}
        </span>
      ),
    },
    {
      key: "joined",
      header: "Joined",
      sortable: true,
      hideOnPhone: true,
      width: "9rem",
      render: (s) => formatJoined(s.subscribedAt),
    },
    {
      key: "status",
      header: "Status",
      sortable: true,
      width: "9rem",
      render: (s) => <Badge variant={s.status}>{cap(s.status)}</Badge>,
    },
  ];

  const withActions = canManage
    ? {
        selection: {
          selected,
          onChange: setSelected,
          rowLabel: (s: SubscriberRecord) => `Select ${s.email}`,
        },
        rowActionHeader: "Actions",
        rowAction: (s: SubscriberRecord) => (
          <Tooltip label="More actions">
            <Menu
              align="end"
              trigger={icon(MORE)}
              triggerVariant="tertiary"
              triggerClassName="kc-icon-btn"
              triggerLabel={`Actions for ${s.email}`}
              hideChevron
            >
              {s.status !== "unsubscribed" && (
                <MenuItem onClick={() => setPending({ kind: "unsubscribe", rows: [s] })}>
                  Unsubscribe
                </MenuItem>
              )}
              <MenuItem variant="danger" onClick={() => setPending({ kind: "delete", rows: [s] })}>
                Delete permanently
              </MenuItem>
            </Menu>
          </Tooltip>
        ),
      }
    : {};
  const eligible = (pending?.rows ?? []).filter((r) => r.status !== "unsubscribed");
  const only = pending?.rows.length === 1 ? pending.rows[0] : null;
  const filtered = q.trim() !== "" || status !== "all";
  return (
    <section className="kc-subscribers">
      <header className="kc-subscribers__head">
        <h1>Subscribers</h1>
        {canExport && (
          <Button variant="secondary" loading={exporting} onClick={() => void onExport()}>
            Export CSV
          </Button>
        )}
      </header>
      <div className="kc-subscribers__filters" role="search">
        <TextField
          size="sm"
          label="Search"
          type="search"
          placeholder="Search name or email"
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <SegmentedControl
          label="Status"
          options={options}
          value={status}
          onChange={(v: StatusFilter) => {
            setStatus(v);
            setPage(1);
          }}
        />
      </div>
      {actionError && (
        <Banner
          variant="danger"
          action={
            <Button variant="tertiary" onClick={() => setActionError(null)}>
              Dismiss
            </Button>
          }
        >
          {actionError}
        </Banner>
      )}
      {selectedRows.length > 0 && (
        <div className="kc-subscribers__bulk" role="region" aria-label="Bulk actions">
          <span className="kc-subscribers__bulk-count">{fmt(selectedRows.length)} selected</span>
          <Button
            variant="secondary"
            disabled={selectedRows.every((r) => r.status === "unsubscribed")}
            onClick={() => setPending({ kind: "unsubscribe", rows: selectedRows })}
          >
            Unsubscribe
          </Button>
          <Button
            variant="secondary"
            onClick={() => setPending({ kind: "delete", rows: selectedRows })}
          >
            Delete
          </Button>
          <IconButton
            label="Clear selection"
            icon={icon(CLOSE)}
            onClick={() => setSelected(new Set())}
          />
        </div>
      )}
      {failed ? (
        <Banner
          variant="danger"
          action={
            <Button variant="tertiary" onClick={() => void load()}>
              Try again
            </Button>
          }
        >
          Could not load subscribers.
        </Banner>
      ) : data === null ? (
        <SkeletonRows label="Loading subscribers" rows={6} avatar />
      ) : (
        <DataTable
          caption="Subscribers"
          columns={columns}
          rows={data.items}
          getRowId={(s) => s.id}
          sort={sort}
          onSortChange={(s) => {
            setSort(s);
            setPage(1);
          }}
          scroll="contained"
          {...withActions}
          pagination={{
            page,
            pageSize,
            total: data.total,
            onPageChange: setPage,
            onPageSizeChange: setPageSize,
          }}
          emptyTitle={filtered ? "No subscribers match" : "No subscribers yet"}
          emptyMessage={
            filtered
              ? "Try a different search or status."
              : "People who sign up on the site appear here."
          }
        />
      )}
      <ConfirmDialog
        open={!!pending}
        onOpenChange={(o) => !o && !busy && setPending(null)}
        variant={pending?.kind === "delete" ? "danger" : "default"}
        busy={busy}
        title={
          pending?.kind === "delete"
            ? only
              ? `Delete ${only.email} permanently?`
              : `Delete ${noun(pending.rows.length)} permanently?`
            : only
              ? `Unsubscribe ${only.email}?`
              : `Unsubscribe ${noun(eligible.length)}?`
        }
        message={
          pending?.kind === "delete"
            ? "This removes their data for good. It can’t be undone."
            : "They stop receiving email. Only they can subscribe again, from the site."
        }
        confirmLabel={pending?.kind === "delete" ? "Delete permanently" : "Unsubscribe"}
        onConfirm={() => void onConfirm()}
      />
    </section>
  );
}
