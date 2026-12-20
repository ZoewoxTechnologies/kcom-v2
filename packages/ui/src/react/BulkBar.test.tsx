import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BulkBar } from "./BulkBar";

describe("BulkBar", () => {
  it("shows the count and its actions, and clears the selection", async () => {
    const onClear = vi.fn();
    render(
      <BulkBar count={1284} onClear={onClear}>
        <button>Delete</button>
      </BulkBar>,
    );
    expect(screen.getByRole("region", { name: "Bulk actions" })).toBeInTheDocument();
    expect(screen.getByText("1,284 selected")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Clear selection" }));
    expect(onClear).toHaveBeenCalledOnce();
  });
});
