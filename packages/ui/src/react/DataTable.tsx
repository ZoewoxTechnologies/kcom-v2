import { useEffect, useId, useRef } from "react";
import { Checkbox } from "./Field";
import { Pagination } from "./Pagination";
import { Select } from "./Select";
import { PAGE_SIZE_OPTIONS } from "./usePageSize";
import type { KeyboardEvent, ReactNode, ThHTMLAttributes } from "react";

export type SortDirection = "ascending" | "descending" | "none";

export interface SortableThProps extends Omit<ThHTMLAttributes<HTMLTableCellElement>, "onClick"> {
  direction?: SortDirection;
  onSort: () => void;
  children: ReactNode;
}

/** Column header with a sort button; sets aria-sort. Parent owns the sort state. */
export function SortableTh({ direction = "none", onSort, children, ...rest }: SortableThProps) {
  return (
    <th {...rest} scope="col" aria-sort={direction}>
      <button type="button" className="kc-table__sort" onClick={onSort}>
        {children}
      </button>
    </th>
  );
}

/** How a long table scrolls: with the page, or inside its card (sticky header, footer stays in view). */
export type TableScroll = "page" | "contained";

/** Scroll container for a <table className="kc-table" data-fit-phone={fitsPhone ? "true" : undefined}>. Put TablePagination inside it as a footer. */
export function TableWrap({
  children,
  scroll = "page",
}: {
  children: ReactNode;
  scroll?: TableScroll;
}) {
  return (
    <div className="kc-table-wrap" data-scroll={scroll === "contained" ? "contained" : undefined}>
      {children}
    </div>
  );
}

/** Full-width row shown when a list has no rows. */
export function TableEmpty({
  colSpan,
  title,
  children,
}: {
  colSpan: number;
  title: string;
  children?: ReactNode;
}) {
  return (
    <tr>
      <td colSpan={colSpan} className="kc-table__empty">
        <strong>{title}</strong>
        {children}
      </td>
    </tr>
  );
}

export interface TablePaginationProps {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  /** Shows a rows-per-page select when given. The page resets to 1 on change. */
  onPageSizeChange?: (pageSize: number) => void;
  pageSizeOptions?: readonly number[];
}

/** "Showing 1–25 of 1,312", an optional rows-per-page select and a borderless <Pagination>. Pages are 1-based. */
export function TablePagination({
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = PAGE_SIZE_OPTIONS,
}: TablePaginationProps) {
  const sizeId = useId();
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const fmt = (n: number) => n.toLocaleString("en-US");
  return (
    <div className="kc-table__foot">
      <div className="kc-table__summary">
        <span>
          Showing {fmt(from)}–{fmt(to)} of {fmt(total)}
        </span>
        {onPageSizeChange && (
          <div className="kc-table__size">
            <label id={`${sizeId}-label`} htmlFor={sizeId}>
              Rows
            </label>
            <Select
              id={sizeId}
              size="sm"
              value={String(pageSize)}
              onChange={(e) => {
                onPageSizeChange(Number(e.target.value));
                onPageChange(1);
              }}
              options={pageSizeOptions.map((n) => ({ value: String(n), label: String(n) }))}
              listLabelledBy={`${sizeId}-label`}
            />
          </div>
        )}
      </div>
      <Pagination page={page} pageCount={pageCount} onPageChange={onPageChange} />
    </div>
  );
}

export interface DataTableSort {
  key: string;
  direction: "ascending" | "descending";
}

export interface DataTableColumn<T> {
  /** Stable id; also the sort key reported to onSortChange. */
  key: string;
  header: ReactNode;
  /** Reads the cell value when no render function is given. */
  accessor?: (row: T) => ReactNode;
  /** Custom cell content; wins over accessor and the row[key] fallback. */
  render?: (row: T) => ReactNode;
  sortable?: boolean;
  align?: "start" | "end";
  width?: string;
  /** Hides the column at phone width so the table fits without sideways scrolling. */
  hideOnPhone?: boolean;
}

export interface DataTableSelection<T> {
  /** Ids of the checked rows. The parent owns this set. */
  selected: ReadonlySet<string | number>;
  onChange: (selected: Set<string | number>) => void;
  /** Names a row's checkbox for screen readers, e.g. "Select grace@example.org". */
  rowLabel: (row: T) => string;
  /** Accessible name for the select-all checkbox in the header. Defaults to "Select all rows". */
  allLabel?: string;
}

export interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  rows: T[];
  getRowId: (row: T) => string | number;
  /** Accessible name for the table. */
  caption: string;
  sort?: DataTableSort | null;
  onSortChange?: (sort: DataTableSort | null) => void;
  pagination?: TablePaginationProps;
  /** "contained" scrolls the body inside the card; set --kc-table-offset to the space above the table. */
  scroll?: TableScroll;
  emptyTitle?: string;
  emptyMessage?: ReactNode;
  /** Makes rows clickable (and keyboard-activatable). */
  onRowClick?: (row: T) => void;
  selectedRowId?: string | number | null;
  /** Extra trailing column, e.g. an edit button. */
  rowAction?: (row: T) => ReactNode;
  rowActionHeader?: string;
  /** Adds a leading checkbox column; the header checkbox selects every row on the page. */
  selection?: DataTableSelection<T>;
}

/** Generic admin list table: controlled sort and pagination, empty state, optional row click/action. */
export function DataTable<T>({
  columns,
  rows,
  getRowId,
  caption,
  sort = null,
  onSortChange,
  pagination,
  scroll = "page",
  emptyTitle = "Nothing to show",
  emptyMessage,
  onRowClick,
  selectedRowId = null,
  rowAction,
  rowActionHeader = "Actions",
  selection,
}: DataTableProps<T>) {
  const colCount = columns.length + (rowAction ? 1 : 0) + (selection ? 1 : 0);
  const allRef = useRef<HTMLInputElement>(null);
  const pickedCount = selection
    ? rows.filter((r) => selection.selected.has(getRowId(r))).length
    : 0;
  const allPicked = rows.length > 0 && pickedCount === rows.length;
  useEffect(() => {
    if (allRef.current) allRef.current.indeterminate = pickedCount > 0 && !allPicked;
  }, [pickedCount, allPicked]);
  const toggleAll = () => {
    if (!selection) return;
    const next = new Set(selection.selected);
    for (const r of rows) {
      if (allPicked) next.delete(getRowId(r));
      else next.add(getRowId(r));
    }
    selection.onChange(next);
  };
  const toggleRow = (id: string | number) => {
    if (!selection) return;
    const next = new Set(selection.selected);
    if (!next.delete(id)) next.add(id);
    selection.onChange(next);
  };
  const next = (key: string): DataTableSort | null => {
    if (sort?.key !== key) return { key, direction: "ascending" };
    return sort.direction === "ascending" ? { key, direction: "descending" } : null;
  };
  const cell = (col: DataTableColumn<T>, row: T): ReactNode =>
    col.render
      ? col.render(row)
      : col.accessor
        ? col.accessor(row)
        : (row as Record<string, ReactNode>)[col.key];
  const alignClass = (col: DataTableColumn<T>) =>
    [col.align === "end" && "kc-table__num", col.hideOnPhone && "kc-table__phone-hide"]
      .filter(Boolean)
      .join(" ") || undefined;
  const fitsPhone = columns.some((c) => c.hideOnPhone);
  const onKey = (event: KeyboardEvent<HTMLTableRowElement>, row: T) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onRowClick?.(row);
    }
  };

  return (
    <TableWrap scroll={scroll}>
      <div className="kc-table-scroll">
        <table className="kc-table" data-fit-phone={fitsPhone ? "true" : undefined}>
          <caption className="kc-table__caption">{caption}</caption>
          <thead>
            <tr>
              {selection && (
                <th scope="col" className="kc-table__select">
                  <Checkbox
                    ref={allRef}
                    label={
                      <span className="kc-table__sr">
                        {selection.allLabel ?? "Select all rows"}
                      </span>
                    }
                    checked={allPicked}
                    disabled={rows.length === 0}
                    onChange={toggleAll}
                  />
                </th>
              )}
              {columns.map((col) =>
                col.sortable && onSortChange ? (
                  <SortableTh
                    key={col.key}
                    className={alignClass(col)}
                    style={col.width ? { inlineSize: col.width } : undefined}
                    direction={sort?.key === col.key ? sort.direction : "none"}
                    onSort={() => onSortChange(next(col.key))}
                  >
                    {col.header}
                  </SortableTh>
                ) : (
                  <th
                    key={col.key}
                    scope="col"
                    className={alignClass(col)}
                    style={col.width ? { inlineSize: col.width } : undefined}
                  >
                    {col.header}
                  </th>
                ),
              )}
              {rowAction && (
                <th scope="col">
                  <span className="kc-table__sr">{rowActionHeader}</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <TableEmpty colSpan={colCount} title={emptyTitle}>
                {emptyMessage}
              </TableEmpty>
            ) : (
              rows.map((row) => {
                const id = getRowId(row);
                const selected = selectedRowId === id || !!selection?.selected.has(id);
                return (
                  <tr
                    key={id}
                    data-selected={selected ? "true" : undefined}
                    className={onRowClick ? "kc-table__row--click" : undefined}
                    tabIndex={onRowClick ? 0 : undefined}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    onKeyDown={onRowClick ? (e) => onKey(e, row) : undefined}
                  >
                    {selection && (
                      <td className="kc-table__select" onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          label={<span className="kc-table__sr">{selection.rowLabel(row)}</span>}
                          checked={selection.selected.has(id)}
                          onChange={() => toggleRow(id)}
                        />
                      </td>
                    )}
                    {columns.map((col, i) => (
                      <td key={col.key} className={alignClass(col)}>
                        {selected && i === 0 && !selection && (
                          <span className="kc-table__sr">Selected: </span>
                        )}
                        {cell(col, row)}
                      </td>
                    ))}
                    {rowAction && <td onClick={(e) => e.stopPropagation()}>{rowAction(row)}</td>}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      {pagination && <TablePagination {...pagination} />}
    </TableWrap>
  );
}
