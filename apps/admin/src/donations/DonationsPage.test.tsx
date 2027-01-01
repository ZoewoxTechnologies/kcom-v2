import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { chooseOption } from "../test-select";
import { DonationsRoutes } from "./DonationsRoutes";

let urls: URL[];

const row = (over: object) => ({
  id: "1",
  reference: "ref-1",
  status: "paid",
  kind: "one_off",
  amountKobo: 500_000,
  currency: "NGN",
  donorName: "Grace Adeyemi",
  donorEmail: "grace@example.org",
  anonymous: false,
  createdAt: "2026-11-14T10:00:00Z",
  ...over,
});
const list = {
  items: [row({}), row({ id: "2", donorName: "Hidden Giver", anonymous: true, status: "pending" })],
  total: 2,
  paidKobo: 500_000,
  paidCount: 2,
};
const detail = {
  ...row({ id: "2", anonymous: true, donorName: "Hidden Giver" }),
  feeKobo: 7_500,
  channel: "card",
  fund: "partnership",
  note: null,
  planCode: null,
  subscriptionCode: null,
  customerCode: null,
  paystackTransactionId: "99",
  paidAt: null,
  receiptSentAt: null,
  updatedAt: "2026-11-14T10:00:00Z",
};

beforeEach(() => {
  urls = [];
  localStorage.clear();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const u = new URL(url);
      urls.push(u);
      const paidOnly = u.searchParams.get("status") === "paid";
      const body =
        u.pathname === "/admin/donations/2" ? detail : paidOnly ? { ...list, paidCount: 1 } : list;
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/donations/*" element={<DonationsRoutes />} />
      </Routes>
    </MemoryRouter>,
  );

describe("Donations", () => {
  it("lists donations with the paid total and flags anonymous gifts", async () => {
    renderAt("/donations");
    expect(await screen.findByText("Grace Adeyemi")).toBeInTheDocument();
    expect(screen.getByText("Hidden Giver")).toBeInTheDocument();
    expect(screen.getByText("Anonymous")).toBeInTheDocument();
    expect(screen.getByText("₦5,000.00", { selector: "strong" })).toBeInTheDocument();
    expect(screen.getByText(/from 2 paid gifts/)).toBeInTheDocument();
  });

  it("sends the chosen filters to the API and counts gifts in the singular", async () => {
    renderAt("/donations");
    await screen.findByText("Grace Adeyemi");
    await chooseOption(userEvent, screen.getByRole("combobox", { name: "Status" }), "paid");
    await vi.waitFor(() => expect(urls.at(-1)!.searchParams.get("status")).toBe("paid"));
    expect(await screen.findByText(/from 1 paid gift$/)).toBeInTheDocument();
  });

  it("opens a donation and shows the donor's real details", async () => {
    renderAt("/donations");
    await userEvent.click(await screen.findByText("Hidden Giver"));
    expect(await screen.findByRole("heading", { name: "Donation" })).toBeInTheDocument();
    expect(await screen.findByText("grace@example.org")).toBeInTheDocument();
    expect(screen.getByText("Anonymous")).toBeInTheDocument();
    expect(screen.getByText("₦75.00")).toBeInTheDocument();
    expect(screen.getByText("Card")).toBeInTheDocument();
    expect(screen.getByText("Partnership")).toBeInTheDocument();
  });

  it("offers Try again when a donation fails to load", async () => {
    let calls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        calls += 1;
        const failing = calls === 1;
        return new Response(JSON.stringify(failing ? { error: "boom" } : detail), {
          status: failing ? 500 : 200,
          headers: { "content-type": "application/json" },
        });
      }),
    );
    renderAt("/donations/2");
    expect(await screen.findByText("Could not load this donation.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("grace@example.org")).toBeInTheDocument();
  });
});
