import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ToastProvider } from "@kcom/ui";
import { SubscribersPage } from "./SubscribersPage";
import { chooseOption } from "../test-select";

let role: "admin" | "editor";
let urls: URL[];

vi.mock("../auth/AuthProvider", () => ({
  useAuth: () => ({ user: { id: "u", name: "Grace", email: "g@x.org", role } }),
}));

const page = {
  items: [
    {
      id: "1",
      name: "Grace Adeyemi",
      email: "grace@example.org",
      status: "confirmed",
      subscribedAt: "2026-11-14T10:00:00Z",
    },
    {
      id: "2",
      name: null,
      email: "ruth@example.org",
      status: "pending",
      subscribedAt: "2026-11-11T10:00:00Z",
    },
  ],
  total: 1312,
  counts: { confirmed: 1284, pending: 14, unsubscribed: 14 },
};

beforeEach(() => {
  role = "admin";
  urls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      urls.push(new URL(url));
      return new Response(JSON.stringify(page), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }),
  );
});
beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

const renderPage = () =>
  render(
    <ToastProvider>
      <SubscribersPage />
    </ToastProvider>,
  );

describe("SubscribersPage", () => {
  it("lists subscribers with status counts and the total", async () => {
    renderPage();
    expect(await screen.findByText("Grace Adeyemi")).toBeInTheDocument();
    expect(screen.getByText("14 Nov 2026")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "All 1,312" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Pending 14" })).toBeInTheDocument();
    expect(screen.getByText("Showing 1–20 of 1,312")).toBeInTheDocument();
  });

  it("asks the API for 20 rows, then the chosen size from page 1", async () => {
    renderPage();
    await screen.findByText("Grace Adeyemi");
    expect(urls.at(-1)!.searchParams.get("limit")).toBe("20");
    await chooseOption(userEvent, screen.getByRole("combobox", { name: "Rows" }), "100");
    await waitFor(() => expect(urls.at(-1)!.searchParams.get("limit")).toBe("100"));
    expect(urls.at(-1)!.searchParams.get("offset")).toBe("0");
  });

  it("searches after a pause without a submit button", async () => {
    renderPage();
    await screen.findByText("Grace Adeyemi");
    await userEvent.type(screen.getByRole("searchbox", { name: "Search" }), "grace");
    await waitFor(() => expect(urls.at(-1)!.searchParams.get("q")).toBe("grace"));
    expect(urls.filter((u) => u.searchParams.has("q"))).toHaveLength(1);
    expect(screen.queryByRole("button", { name: /^search$/i })).toBeNull();
  });

  it("starts a new search from page 1 without asking for it on the old page", async () => {
    renderPage();
    await screen.findByText("Grace Adeyemi");
    await userEvent.click(screen.getByRole("button", { name: "Page 2" }));
    await waitFor(() => expect(urls.at(-1)!.searchParams.get("offset")).toBe("20"));
    await userEvent.type(screen.getByRole("searchbox", { name: "Search" }), "grace");
    await waitFor(() => expect(urls.at(-1)!.searchParams.get("q")).toBe("grace"));
    const searches = urls.filter((u) => u.searchParams.has("q"));
    expect(searches.map((u) => u.searchParams.get("offset"))).toEqual(["0"]);
  });

  it("filters by status from the segmented control", async () => {
    renderPage();
    await screen.findByText("Grace Adeyemi");
    await userEvent.click(screen.getByRole("radio", { name: "Pending 14" }));
    await waitFor(() => expect(urls.at(-1)!.searchParams.get("status")).toBe("pending"));
  });

  it("shows Export CSV to admins only", async () => {
    renderPage();
    expect(await screen.findByRole("button", { name: "Export CSV" })).toBeInTheDocument();
  });

  it("hides Export CSV from editors", async () => {
    role = "editor";
    renderPage();
    await screen.findByText("Grace Adeyemi");
    expect(screen.queryByRole("button", { name: "Export CSV" })).toBeNull();
  });
});

describe("SubscribersPage actions", () => {
  type Call = { url: URL; method: string; body: unknown };
  let calls: Call[];
  let failActions: boolean;
  let counts: typeof page.counts;

  beforeEach(() => {
    calls = [];
    failActions = false;
    counts = page.counts;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        const method = init?.method ?? "GET";
        calls.push({
          url: new URL(url),
          method,
          body: init?.body ? JSON.parse(String(init.body)) : undefined,
        });
        const json = (body: unknown, status = 200) =>
          new Response(JSON.stringify(body), {
            status,
            headers: { "content-type": "application/json" },
          });
        if (method !== "GET") {
          return failActions ? json({ error: { message: "nope" } }, 500) : json({ ok: true });
        }
        return json({ ...page, counts });
      }),
    );
  });

  /** Opens a row's menu and returns the menu items inside it (every row has its own menu). */
  const openMenu = async (email: string) => {
    const trigger = screen.getByRole("button", { name: `Actions for ${email}` });
    await userEvent.click(trigger);
    return within(trigger.closest<HTMLElement>("[data-kc-menu]")!);
  };
  const actionCalls = () => calls.filter((c) => c.method !== "GET");

  it("hides every action from editors", async () => {
    role = "editor";
    renderPage();
    await screen.findByText("Grace Adeyemi");
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.queryByRole("button", { name: /Actions for/ })).toBeNull();
  });

  it("offers Unsubscribe only on rows that can still be unsubscribed", async () => {
    renderPage();
    await screen.findByText("Grace Adeyemi");
    const grace = await openMenu("grace@example.org");
    expect(grace.getByRole("menuitem", { name: "Unsubscribe", hidden: true })).toBeInTheDocument();
    expect(
      grace.getByRole("menuitem", { name: "Delete permanently", hidden: true }),
    ).toBeInTheDocument();
  });

  it("unsubscribes one subscriber from the row menu, then refreshes the counts", async () => {
    renderPage();
    await screen.findByText("Grace Adeyemi");
    const menu = await openMenu("grace@example.org");
    await userEvent.click(menu.getByRole("menuitem", { name: "Unsubscribe", hidden: true }));
    expect(await screen.findByText("Unsubscribe grace@example.org?")).toBeInTheDocument();
    counts = { confirmed: 1283, pending: 14, unsubscribed: 15 };
    await userEvent.click(screen.getByRole("button", { name: "Unsubscribe" }));
    await waitFor(() =>
      expect(actionCalls()).toEqual([
        expect.objectContaining({
          method: "POST",
          body: { ids: ["1"] },
        }),
      ]),
    );
    expect(await screen.findByText("Unsubscribed 1 subscriber")).toBeInTheDocument();
    expect(await screen.findByRole("radio", { name: "Unsubscribed 15" })).toBeInTheDocument();
  });

  it("names the email and says deleting cannot be undone", async () => {
    renderPage();
    await screen.findByText("Grace Adeyemi");
    const menu = await openMenu("ruth@example.org");
    await userEvent.click(menu.getByRole("menuitem", { name: "Delete permanently", hidden: true }));
    expect(await screen.findByText("Delete ruth@example.org permanently?")).toBeInTheDocument();
    expect(screen.getByText(/can’t be undone/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Delete permanently" }));
    await waitFor(() =>
      expect(actionCalls()).toEqual([
        expect.objectContaining({ method: "DELETE", body: { ids: ["2"] } }),
      ]),
    );
    expect(await screen.findByText("Deleted 1 subscriber")).toBeInTheDocument();
  });

  it("acts on checked rows with a count in the confirmation", async () => {
    renderPage();
    await screen.findByText("Grace Adeyemi");
    await userEvent.click(screen.getByRole("checkbox", { name: "Select all rows" }));
    expect(screen.getByText("2 selected")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(await screen.findByText("Delete 2 subscribers permanently?")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Delete permanently" }));
    await waitFor(() =>
      expect(actionCalls()).toEqual([
        expect.objectContaining({ method: "DELETE", body: { ids: ["1", "2"] } }),
      ]),
    );
    await waitFor(() => expect(screen.queryByText("2 selected")).toBeNull());
  });

  it("keeps rows and shows an error banner when the action fails", async () => {
    failActions = true;
    renderPage();
    await screen.findByText("Grace Adeyemi");
    await userEvent.click(screen.getByRole("checkbox", { name: "Select grace@example.org" }));
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    await userEvent.click(await screen.findByRole("button", { name: "Delete permanently" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn’t delete 1 subscriber. Nothing was changed.",
    );
    expect(screen.getByText("Grace Adeyemi")).toBeInTheDocument();
    expect(screen.getByText("1 selected")).toBeInTheDocument();
  });

  it("cancelling sends nothing", async () => {
    renderPage();
    await screen.findByText("Grace Adeyemi");
    await userEvent.click(screen.getByRole("checkbox", { name: "Select grace@example.org" }));
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    await userEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(actionCalls()).toEqual([]);
  });
});
