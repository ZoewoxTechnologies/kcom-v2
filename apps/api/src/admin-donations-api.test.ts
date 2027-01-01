import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { donations } from "@kcom/db";
import { createTestDb } from "@kcom/db/test-db";
import { createApp } from "./app.js";
import { seedUser } from "./seed-users.js";

const PASSWORD = "correct horse battery";
const ORIGIN = "http://admin.test";
const authOpts = { secret: "x".repeat(40), baseURL: "http://api.test" };

type Row = {
  id: string;
  reference: string;
  status: string;
  donorName: string;
  donorEmail: string;
  anonymous: boolean;
};
type List = { items: Row[]; total: number; paidKobo: number; paidCount: number };

let app: ReturnType<typeof createApp>;
let db: Awaited<ReturnType<typeof createTestDb>>;
let admin: string;
let editor: string;
let ids: Record<string, string>;

async function signIn(email: string) {
  const res = await app.request("/api/auth/sign-in/email", {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN, "x-forwarded-for": "10.0.0.4" },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  return res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
}

const call = (path: string, cookie: string | null) =>
  app.request(`/admin/donations${path}`, {
    headers: { origin: ORIGIN, ...(cookie ? { cookie } : {}) },
  });
const list = async (path: string) => (await (await call(path, admin)).json()) as List;
const refs = (l: List) => l.items.map((i) => i.reference);

// Fixed clock so the fixtures' ages are known: ref-c (pending, 12 Jan 10:00Z) is 23 hours old.
const NOW = new Date("2026-01-13T09:00:00Z");
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 60 * 60 * 1000);

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  db = await createTestDb();
  await seedUser(db, { email: "admin@example.test", password: PASSWORD, role: "admin" });
  await seedUser(db, { email: "editor@example.test", password: PASSWORD, role: "editor" });
  app = createApp(db, { corsOrigins: [ORIGIN], auth: authOpts });
  admin = await signIn("admin@example.test");
  editor = await signIn("editor@example.test");
  ids = {};
  const seed = async (
    reference: string,
    v: Partial<typeof donations.$inferInsert>,
    createdAt: Date,
  ) => {
    const [row] = await db
      .insert(donations)
      .values({
        reference,
        amountKobo: 100_000,
        donorName: "Grace Okoro",
        donorEmail: "grace@example.org",
        ...v,
        createdAt,
      })
      .returning({ id: donations.id });
    ids[reference] = row!.id;
  };
  await seed("ref-a", { status: "paid" }, new Date("2026-01-10T10:00:00Z"));
  await seed(
    "ref-b",
    {
      status: "paid",
      anonymous: true,
      donorName: "Hidden Giver",
      donorEmail: "hidden@example.org",
      amountKobo: 250_000,
    },
    new Date("2026-01-11T10:00:00Z"),
  );
  await seed(
    "ref-c",
    { status: "pending", kind: "recurring_first" },
    new Date("2026-01-12T10:00:00Z"),
  );
  await seed(
    "ref-d",
    { status: "failed", donorName: "100% Real_Name" },
    new Date("2026-01-13T10:00:00Z"),
  );
});

afterEach(() => vi.useRealTimers());

describe("admin donations", () => {
  it("requires an admin", async () => {
    expect((await call("", null)).status).toBe(401);
    expect((await call("", editor)).status).toBe(403);
    expect((await call(`/${ids["ref-a"]}`, editor)).status).toBe(403);
  });

  it("summarises gifts paid in the current Lagos month", async () => {
    const add = async (reference: string, status: string, paidAt: string, amountKobo: number) => {
      await db.insert(donations).values({
        reference,
        status: status as "paid",
        amountKobo,
        donorName: "Month Giver",
        donorEmail: "month@example.org",
        paidAt: new Date(paidAt),
        // Started long before: only the paid date decides the month.
        createdAt: new Date("2025-11-01T10:00:00Z"),
      });
    };
    const summary = async () => (await call("/summary", admin)).json();
    expect(await summary()).toEqual({ paidKobo: 0, paidCount: 0 });

    // Lagos is UTC+1: January runs from 31 Dec 23:00Z up to 31 Jan 23:00Z.
    await add("before", "paid", "2025-12-31T22:59:59Z", 1);
    await add("first", "paid", "2025-12-31T23:00:00Z", 100_000);
    await add("last", "paid", "2026-01-31T22:59:59Z", 20_000);
    await add("after", "paid", "2026-01-31T23:00:00Z", 2);
    for (const status of ["pending", "failed", "abandoned", "refunded", "disputed"]) {
      await add(status, status, "2026-01-10T10:00:00Z", 5);
    }
    expect(await summary()).toEqual({ paidKobo: 120_000, paidCount: 2 });
  });

  it("keeps the summary to those who can see donations", async () => {
    expect((await call("/summary", null)).status).toBe(401);
    expect((await call("/summary", editor)).status).toBe(403);
  });

  it("lists newest first, paginates and totals paid money across the filter", async () => {
    const all = await list("");
    expect(refs(all)).toEqual(["ref-d", "ref-c", "ref-b", "ref-a"]);
    expect(all.total).toBe(4);
    expect(all.paidKobo).toBe(350_000);
    expect(all.paidCount).toBe(2);
    const page = await list("?limit=2&offset=2");
    expect(refs(page)).toEqual(["ref-b", "ref-a"]);
    expect(page.paidKobo).toBe(350_000);
    expect((await call("?limit=0", admin)).status).toBe(400);
  });

  it("filters by status, kind and date (Lagos days, inclusive)", async () => {
    expect(refs(await list("?status=paid"))).toEqual(["ref-b", "ref-a"]);
    expect(refs(await list("?kind=recurring_first"))).toEqual(["ref-c"]);
    expect(refs(await list("?from=2026-01-11&to=2026-01-12"))).toEqual(["ref-c", "ref-b"]);
    expect((await list("?status=pending")).paidKobo).toBe(0);
    expect((await list("?status=pending")).paidCount).toBe(0);
    const oneDay = await list("?from=2026-01-11&to=2026-01-11");
    expect([oneDay.paidCount, oneDay.paidKobo]).toEqual([1, 250_000]);
    expect((await call("?status=nope", admin)).status).toBe(400);
    expect((await call("?from=yesterday", admin)).status).toBe(400);
    expect((await call("?from=2026-99-99", admin)).status).toBe(400);
    expect((await call("?to=2026-02-31", admin)).status).toBe(400);
  });

  it("cuts days at Lagos midnight, not UTC midnight", async () => {
    // 22:59Z is 23:59 on 14 Jan in Lagos; 23:00Z is already 00:00 on 15 Jan.
    for (const [reference, at] of [
      ["ref-late", "2026-01-14T22:59:00Z"],
      ["ref-early", "2026-01-14T23:00:00Z"],
    ] as const) {
      await db.insert(donations).values({
        reference,
        amountKobo: 100_000,
        donorName: "Night Giver",
        donorEmail: "night@example.org",
        createdAt: new Date(at),
      });
    }
    expect(refs(await list("?q=night&to=2026-01-14"))).toEqual(["ref-late"]);
    expect(refs(await list("?q=night&from=2026-01-15"))).toEqual(["ref-early"]);
  });

  it("searches name, email and reference, matching % and _ literally", async () => {
    expect(refs(await list("?q=grace"))).toEqual(["ref-d", "ref-c", "ref-a"]);
    expect(refs(await list("?q=hidden@"))).toEqual(["ref-b"]);
    expect(refs(await list("?q=ref-c"))).toEqual(["ref-c"]);
    expect(refs(await list("?q=100%25%20Real_"))).toEqual(["ref-d"]);
    expect(refs(await list("?q=%25"))).toEqual(["ref-d"]);
  });

  it("shows the real name and email of anonymous gifts, flagged", async () => {
    const row = (await list("?q=ref-b")).items[0]!;
    expect(row).toMatchObject({
      anonymous: true,
      donorName: "Hidden Giver",
      donorEmail: "hidden@example.org",
    });
    const res = await call(`/${ids["ref-b"]}`, admin);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      reference: "ref-b",
      anonymous: true,
      donorName: "Hidden Giver",
      amountKobo: 250_000,
    });
  });

  it("returns 404 for an unknown id and 400 for a malformed one", async () => {
    expect((await call("/00000000-0000-4000-8000-000000000000", admin)).status).toBe(404);
    expect((await call("/not-a-uuid", admin)).status).toBe(400);
  });

  it("shows a gift pending for over 24 hours as abandoned, in the list and on the detail", async () => {
    for (const [reference, age] of [
      ["ref-stale", 25],
      ["ref-fresh", 1],
    ] as const) {
      const [row] = await db
        .insert(donations)
        .values({
          reference,
          amountKobo: 100_000,
          donorName: "Unfinished Giver",
          donorEmail: "unfinished@example.org",
          createdAt: hoursAgo(age),
        })
        .returning({ id: donations.id });
      ids[reference] = row!.id;
    }
    const statusOf = async (q: string) => (await list(`?q=${q}`)).items[0]!.status;
    expect(await statusOf("ref-stale")).toBe("abandoned");
    expect(await statusOf("ref-fresh")).toBe("pending");
    expect(refs(await list("?q=unfinished&status=abandoned"))).toEqual(["ref-stale"]);
    expect(refs(await list("?q=unfinished&status=pending"))).toEqual(["ref-fresh"]);
    const detail = async (ref: string) => (await (await call(`/${ids[ref]}`, admin)).json()) as Row;
    expect((await detail("ref-stale")).status).toBe("abandoned");
    expect((await detail("ref-fresh")).status).toBe("pending");
  });
});
