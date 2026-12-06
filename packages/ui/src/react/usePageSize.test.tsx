// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { act, render, renderHook, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { DataTable } from "./DataTable";
import { DEFAULT_PAGE_SIZE, PAGE_SIZE_OPTIONS, readPageSize, usePageSize } from "./usePageSize";

beforeEach(() => localStorage.clear());

describe("usePageSize", () => {
  it("defaults to 20", () => {
    expect(DEFAULT_PAGE_SIZE).toBe(20);
    expect(PAGE_SIZE_OPTIONS).toEqual([10, 20, 50, 100]);
    const { result } = renderHook(() => usePageSize("t"));
    expect(result.current[0]).toBe(20);
  });

  it("remembers the choice per table id", () => {
    const first = renderHook(() => usePageSize("capsules"));
    act(() => first.result.current[1](50));
    expect(first.result.current[0]).toBe(50);
    expect(renderHook(() => usePageSize("capsules")).result.current[0]).toBe(50);
    expect(renderHook(() => usePageSize("blog")).result.current[0]).toBe(20);
  });

  it("ignores stored values that are not an allowed size", () => {
    localStorage.setItem("kc:page-size:t", "7");
    expect(readPageSize("t")).toBe(20);
    localStorage.setItem("kc:page-size:t", "500");
    expect(readPageSize("t")).toBe(20);
  });
});

describe("DataTable rows per page", () => {
  const rows = Array.from({ length: 120 }, (_, i) => ({ id: i }));
  function Harness() {
    const [page, setPage] = useState(3);
    const [pageSize, setPageSize] = usePageSize("harness");
    return (
      <DataTable
        caption="Rows"
        columns={[{ key: "id", header: "Id" }]}
        rows={rows.slice((page - 1) * pageSize, page * pageSize)}
        getRowId={(r) => r.id}
        scroll="contained"
        pagination={{
          page,
          pageSize,
          total: rows.length,
          onPageChange: setPage,
          onPageSizeChange: setPageSize,
        }}
      />
    );
  }

  it("offers 10/20/50/100, starts at 20, and returns to page 1 on change", async () => {
    render(<Harness />);
    const select = screen.getByRole("combobox", { name: "Rows" });
    expect(select).toHaveTextContent("20");
    await userEvent.click(select);
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual([
      "10",
      "20",
      "50",
      "100",
    ]);
    await userEvent.keyboard("{Escape}");
    expect(screen.getByText("Showing 41–60 of 120")).toBeInTheDocument();
    await userEvent.click(select);
    await userEvent.click(screen.getByRole("option", { name: "50" }));
    expect(screen.getByText("Showing 1–50 of 120")).toBeInTheDocument();
    expect(localStorage.getItem("kc:page-size:harness")).toBe("50");
  });

  it("marks contained tables and hides the select without a handler", () => {
    const { container } = render(<Harness />);
    expect(container.querySelector('[data-scroll="contained"]')).not.toBeNull();
    const plain = render(
      <DataTable
        caption="Plain"
        columns={[{ key: "id", header: "Id" }]}
        rows={rows.slice(0, 2)}
        getRowId={(r) => r.id}
        pagination={{ page: 1, pageSize: 10, total: 2, onPageChange: () => {} }}
      />,
    );
    expect(plain.container.querySelector("[data-scroll]")).toBeNull();
    expect(plain.container.querySelector("[role=combobox]")).toBeNull();
  });
});
