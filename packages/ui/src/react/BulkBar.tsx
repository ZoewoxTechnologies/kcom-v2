import type { ReactNode } from "react";
import { IconButton } from "./IconButton";

export interface BulkBarProps {
  /** How many rows are selected. */
  count: number;
  /** Actions for the selection, usually secondary Buttons. */
  children: ReactNode;
  /** Ends the selection; shown as the × button. */
  onClear: () => void;
  /** Names the bar for screen readers. */
  label?: string;
  /** Accessible name of the clear button. */
  clearLabel?: string;
}

const CLOSE = (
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
    <path d="M6 6l12 12" />
    <path d="M18 6L6 18" />
  </svg>
);

/** Bar above a table while rows are checked: the count, the actions, and a clear (×) button. */
export function BulkBar({
  count,
  children,
  onClear,
  label = "Bulk actions",
  clearLabel = "Clear selection",
}: BulkBarProps) {
  return (
    <div className="kc-bulk-bar" role="region" aria-label={label}>
      <span className="kc-bulk-bar__count">{count.toLocaleString("en")} selected</span>
      {children}
      <IconButton label={clearLabel} icon={CLOSE} onClick={onClear} />
    </div>
  );
}
