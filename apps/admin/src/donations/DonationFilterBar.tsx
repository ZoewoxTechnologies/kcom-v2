import { Button, SelectField, TextField } from "@kcom/ui";
import { capitalise } from "../lib/text";
import {
  asKindFilter,
  asStatusFilter,
  DONATION_KINDS,
  DONATION_STATUSES,
  type DonationFilters,
} from "./api";

interface Props {
  searchText: string;
  onSearchText: (text: string) => void;
  filters: DonationFilters;
  onChange: (patch: Partial<Omit<DonationFilters, "q">>) => void;
  /** Whether anything is narrowing the list; shows "Clear filters". */
  active: boolean;
  onClear: () => void;
}

/** Search box, status, kind and date-range filters for the donations list. */
export function DonationFilterBar({
  searchText,
  onSearchText,
  filters,
  onChange,
  active,
  onClear,
}: Props) {
  return (
    <div className="kc-donations__filters" role="search">
      <TextField
        size="sm"
        label="Search"
        type="search"
        placeholder="Name, email, reference"
        value={searchText}
        onChange={(e) => onSearchText(e.target.value)}
      />
      <SelectField
        size="sm"
        label="Status"
        value={filters.status}
        onChange={(e) => onChange({ status: asStatusFilter(e.target.value) })}
      >
        <option value="">All statuses</option>
        {DONATION_STATUSES.map((s) => (
          <option key={s} value={s}>
            {capitalise(s)}
          </option>
        ))}
      </SelectField>
      <SelectField
        size="sm"
        label="Kind"
        value={filters.kind}
        onChange={(e) => onChange({ kind: asKindFilter(e.target.value) })}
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
        onChange={(e) => onChange({ from: e.target.value })}
      />
      <TextField
        size="sm"
        label="To"
        type="date"
        value={filters.to}
        min={filters.from || undefined}
        onChange={(e) => onChange({ to: e.target.value })}
      />
      {active && (
        <Button variant="tertiary" onClick={onClear}>
          Clear filters
        </Button>
      )}
    </div>
  );
}
