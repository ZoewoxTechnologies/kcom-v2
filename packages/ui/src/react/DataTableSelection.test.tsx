// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DataTable } from "./DataTable";

type Row = { id: number; name: string };
const rows: Row[] = [
  { id: 1, name: "Ada" },
  { id: 2, name: "Bo" },
];
const columns = [{ key: "name", header: "Name" }];

const setup = (selected: number[] = []) => {
  const onChange = vi.fn();
  render(
    <DataTable
      caption="People"
      columns={columns}
      rows={rows}
      getRowId={(r) => r.id}
      selection={{
        selected: new Set(selected),
        onChange,
        rowLabel: (r) => `Select ${r.name}`,
      }}
    />,
  );
  return onChange;
};

describe("DataTable selection", () => {
  it("adds a checkbox per row, named for screen readers", () => {
    setup([1]);
    expect(screen.getByRole("checkbox", { name: "Select Ada" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Select Bo" })).not.toBeChecked();
  });

  it("reports the new set when a row is toggled", async () => {
    const onChange = setup([1]);
    await userEvent.click(screen.getByRole("checkbox", { name: "Select Bo" }));
    expect([...onChange.mock.calls[0]![0]]).toEqual([1, 2]);
    await userEvent.click(screen.getByRole("checkbox", { name: "Select Ada" }));
    expect([...onChange.mock.calls[1]![0]]).toEqual([]);
  });

  it("selects every row from the header, and clears them when all are selected", async () => {
    const onChange = setup();
    await userEvent.click(screen.getByRole("checkbox", { name: "Select all rows" }));
    expect([...onChange.mock.calls[0]![0]]).toEqual([1, 2]);
  });

  it("clears all from the header when every row is selected", async () => {
    const onChange = setup([1, 2]);
    const all = screen.getByRole("checkbox", { name: "Select all rows" });
    expect(all).toBeChecked();
    await userEvent.click(all);
    expect([...onChange.mock.calls[0]![0]]).toEqual([]);
  });

  it("marks the header checkbox mixed when only some rows are selected", () => {
    setup([1]);
    const all = screen.getByRole("checkbox", { name: "Select all rows" }) as HTMLInputElement;
    expect(all.indeterminate).toBe(true);
    expect(all).not.toBeChecked();
  });
});
