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
let trash: typeof items;
let deletes: string[];
let restores: string[];
let failId: string | null;

beforeEach(() => {
  role = "admin";
  deletes = [];
  restores = [];
  trash = [];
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
        trash.push(...items.filter((i) => i.id === id));
        items = items.filter((i) => i.id !== id);
        return new Response(null, { status: 204 });
      }
      if (init?.method === "POST" && pathname.endsWith("/restore")) {
        const id = pathname.split("/").at(-2)!;
        if (id === failId) {
          return new Response(
            JSON.stringify({
              error: "day_taken",
              message: "Another capsule already has that day.",
            }),
            {
              status: 409,
              headers: { "content-type": "application/json" },
            },
          );
        }
        restores.push(id);
        items.push(...trash.filter((i) => i.id === id));
        trash = trash.filter((i) => i.id !== id);
        return new Response(JSON.stringify({ id }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      const source = new URL(url).searchParams.get("deleted") === "true" ? trash : items;
      const body = pathname.endsWith("/series")
        ? { items: [], total: 0 }
        : { items: source.map((i) => ({ ...base, ...i })), total: source.length };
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

const showDeleted = async () => {
  await userEvent.click(screen.getByRole("combobox", { name: /^Status/ }));
  await userEvent.click(await screen.findByRole("option", { name: "Deleted" }));
};

describe("deleting capsules from the list", () => {
  it("lets editors select and delete", async () => {
    role = "editor";
    renderPage();
    expect(await screen.findByRole("checkbox", { name: "Select First" })).toBeInTheDocument();
  });

  it("offers no selection to viewers", async () => {
    role = "viewer" as never;
    renderPage();
    await screen.findByText("First");
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("asks in the page first, and cancelling deletes nothing", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("checkbox", { name: "Select First" }));
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText("Delete “First”?")).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        /It leaves the site.*its link goes to the capsule list.*bring it back/,
      ),
    ).toBeInTheDocument();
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
    expect(within(dialog).getByText("Delete 2 capsules?")).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        /They leave the site.*their links go to the capsule list.*bring them back/,
      ),
    ).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(deletes.sort()).toEqual(["a", "b"]));
    expect(await screen.findByText("No capsules match")).toBeInTheDocument();
    expect(screen.getByText("Deleted 2 capsules")).toBeInTheDocument();
  });

  it("reports a capsule that could not be deleted and keeps it listed", async () => {
    failId = "b";
    renderPage();
    await userEvent.click(await screen.findByRole("checkbox", { name: "Select all rows" }));
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    await userEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Delete" }),
    );
    expect(await screen.findByText("Couldn’t delete 1 capsule")).toBeInTheDocument();
    expect(screen.getByText("Deleted 1 capsule")).toBeInTheDocument();
    expect(await screen.findByText("Second")).toBeInTheDocument();
    expect(screen.queryByText("First")).toBeNull();
  });
});

describe("restoring deleted capsules", () => {
  beforeEach(() => {
    trash = [{ id: "z", title: "Gone", publishAt: "2026-11-09T23:00:00Z" }];
  });

  it("lists deleted capsules in their own view, not the normal one", async () => {
    renderPage();
    await screen.findByText("First");
    expect(screen.queryByText("Gone")).toBeNull();
    await showDeleted();
    expect(await screen.findByText("Gone")).toBeInTheDocument();
    expect(screen.queryByText("First")).toBeNull();
  });

  it("restores the selected capsule and it returns to the list", async () => {
    renderPage();
    await screen.findByText("First");
    await showDeleted();
    await userEvent.click(await screen.findByRole("checkbox", { name: "Select Gone" }));
    await userEvent.click(screen.getByRole("button", { name: "Restore" }));
    await waitFor(() => expect(restores).toEqual(["z"]));
    expect(await screen.findByText("Restored 1 capsule")).toBeInTheDocument();
    expect(screen.queryByText("Gone")).toBeNull();
  });

  it("says why a restore was refused", async () => {
    failId = "z";
    renderPage();
    await screen.findByText("First");
    await showDeleted();
    await userEvent.click(await screen.findByRole("checkbox", { name: "Select Gone" }));
    await userEvent.click(screen.getByRole("button", { name: "Restore" }));
    expect(await screen.findByText("Couldn’t restore 1 capsule")).toBeInTheDocument();
    expect(screen.getByText("Gone")).toBeInTheDocument();
  });
});
