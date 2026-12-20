import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { ToastProvider } from "@kcom/ui";
import { CapsulesPage } from "./CapsulesPage";

let role: "admin" | "editor";
vi.mock("../auth/AuthProvider", () => ({
  useAuth: () => ({ user: { id: "1", name: "Grace", email: "g@example.com", role } }),
}));

const base = { slug: "x", seriesId: null, partNumber: null, status: "draft" };
let items: { id: string; title: string; publishAt: string }[];
let deletes: string[];
let failId: string | null;

beforeEach(() => {
  role = "admin";
  deletes = [];
  failId = null;
  localStorage.clear();
  items = [
    { id: "a", title: "First", publishAt: "2026-11-10T23:00:00Z" },
    { id: "b", title: "Second", publishAt: "2026-11-11T23:00:00Z" },
  ];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const { pathname } = new URL(url);
      if (init?.method === "DELETE") {
        const id = pathname.split("/").pop()!;
        if (id === failId) return new Response("{}", { status: 500 });
        deletes.push(id);
        items = items.filter((i) => i.id !== id);
        return new Response(null, { status: 204 });
      }
      const body = pathname.endsWith("/series")
        ? { items: [], total: 0 }
        : { items: items.map((i) => ({ ...base, ...i })), total: items.length };
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

const renderPage = () =>
  render(
    <ToastProvider>
      <MemoryRouter>
        <CapsulesPage />
      </MemoryRouter>
    </ToastProvider>,
  );

describe("deleting capsules from the list", () => {
  it("offers no selection to editors", async () => {
    role = "editor";
    renderPage();
    await screen.findByText("First");
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("asks in the page first, and cancelling deletes nothing", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("checkbox", { name: "Select First" }));
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText("Delete “First” permanently?")).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(deletes).toEqual([]);
    expect(screen.getByText("First")).toBeInTheDocument();
  });

  it("deletes the selected capsules once confirmed and reloads the list", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("checkbox", { name: "Select all rows" }));
    expect(screen.getByText("2 selected")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText("Delete 2 capsules permanently?")).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete permanently" }));
    await waitFor(() => expect(deletes.sort()).toEqual(["a", "b"]));
    expect(await screen.findByText("No capsules match")).toBeInTheDocument();
    expect(screen.getByText("Deleted 2 capsules")).toBeInTheDocument();
  });

  it("reports a capsule that could not be deleted and keeps it listed", async () => {
    failId = "b";
    renderPage();
    await userEvent.click(await screen.findByRole("checkbox", { name: "Select all rows" }));
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    await userEvent.click(await screen.findByRole("button", { name: "Delete permanently" }));
    expect(await screen.findByText("Couldn’t delete 1 capsule")).toBeInTheDocument();
    expect(screen.getByText("Deleted 1 capsule")).toBeInTheDocument();
    expect(await screen.findByText("Second")).toBeInTheDocument();
    expect(screen.queryByText("First")).toBeNull();
  });
});
