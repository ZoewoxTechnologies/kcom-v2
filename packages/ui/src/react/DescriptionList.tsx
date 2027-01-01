import type { ReactNode } from "react";

export interface DescriptionItem {
  label: string;
  /** Rendered as the value; an empty value shows a dash. */
  value: ReactNode;
}

export interface DescriptionListProps {
  items: readonly DescriptionItem[];
  className?: string;
}

/** Label and value pairs for a detail view, as a semantic description list.
    Import "@kcom/ui/description-list.css". */
export function DescriptionList({ items, className }: DescriptionListProps) {
  return (
    <dl className={["kc-dl", className].filter(Boolean).join(" ")}>
      {items.map(({ label, value }) => (
        <div key={label} className="kc-dl__row">
          <dt>{label}</dt>
          <dd>{value === null || value === undefined || value === "" ? "—" : value}</dd>
        </div>
      ))}
    </dl>
  );
}
