import { beforeEach, describe, expect, it } from "vitest";
import { lagosMonth, lagosMonthRange } from "@kcom/content";
import { activityLog, capsules } from "@kcom/db";
import { createTestDb } from "@kcom/db/test-db";
import { createApp } from "./app.js";
import { rolePermissions } from "./permissions.js";
import { seedUser } from "./seed-users.js";
import { sanitizeRichText } from "./content/index.js";

const PASSWORD = "correct horse battery";
const ORIGIN = "http://admin.test";
const authOpts = { secret: "x".repeat(40), baseURL: "http://api.test" };
const doc = (text: string) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

let db: Awaited<ReturnType<typeof createTestDb>>;
let app: ReturnType<typeof createApp>;
let editor: string;
let admin: string;

async function signIn(email: string) {
  const res = await app.request("/api/auth/sign-in/email", {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN, "x-forwarded-for": "10.0.0.1" },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  return res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
}

const call = (path: string, cookie: string | null, method = "GET", body?: unknown) =>
  app.request(path, {
    method,
    headers: {
      origin: ORIGIN,
      ...(cookie ? { cookie } : {}),
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

const valid = (over: Record<string, unknown> = {}) => ({
  title: "Hello",
  slug: "hello",
  body: doc("hi"),
  ...over,
});

beforeEach(async () => {
  db = await createTestDb();
  await seedUser(db, { email: "admin@example.test", password: PASSWORD, role: "admin" });
  await seedUser(db, { email: "editor@example.test", password: PASSWORD, role: "editor" });
  app = createApp(db, { corsOrigins: [ORIGIN], auth: authOpts });
  editor = await signIn("editor@example.test");
  admin = await signIn("admin@example.test");
});

describe("permissions", () => {
  it.each([
    ["GET", "/admin/capsules"],
    ["POST", "/admin/capsules"],
    ["GET", "/admin/series"],
    ["POST", "/admin/series"],
    ["DELETE", "/admin/series/00000000-0000-4000-8000-000000000000"],
  ])("%s %s needs a session", async (method, path) => {
    const res = await call(path, null, method, method === "POST" ? {} : undefined);
    expect(res.status).toBe(401);
  });

  it("lets editors and admins create a draft", async () => {
    expect((await call("/admin/capsules", editor, "POST", valid())).status).toBe(201);
    expect((await call("/admin/capsules", admin, "POST", valid({ slug: "two" }))).status).toBe(201);
  });
});

describe("admin capsule CRUD", () => {
  it("creates with defaults, reads, updates and deletes", async () => {
    const created = await call("/admin/capsules", editor, "POST", valid());
    const row = (await created.json()) as { id: string; status: string; decrees: string[] };
    expect(row.status).toBe("draft");
    expect(row.decrees).toEqual([]);

    expect((await call(`/admin/capsules/${row.id}`, editor)).status).toBe(200);
    const patched = await call(`/admin/capsules/${row.id}`, editor, "PATCH", { title: "New" });
    expect(((await patched.json()) as { title: string }).title).toBe("New");
    const list = (await (await call("/admin/capsules?status=draft&limit=1", editor)).json()) as {
      items: unknown[];
      total: number;
    };
    expect([list.items.length, list.total]).toEqual([1, 1]);
    expect((await call(`/admin/capsules/${row.id}`, admin, "DELETE")).status).toBe(204);
    expect((await call(`/admin/capsules/${row.id}`, editor)).status).toBe(404);
  });

  it("filters the list by publishAt range, half-open", async () => {
    const at = (slug: string, publishAt: string) =>
      call("/admin/capsules", editor, "POST", valid({ slug, publishAt, status: "draft" }));
    // Lagos midnight of 1 Dec is 23:00 UTC on 30 Nov.
    await at("last-of-nov", "2026-11-30T22:59:00Z");
    await at("first-of-dec", "2026-11-30T23:00:00Z");
    await at("first-of-jan", "2026-12-31T23:00:00Z");
    const slugs = async (qs: string) =>
      (
        (await (await call(`/admin/capsules?${qs}`, editor)).json()) as {
          items: { slug: string }[];
          total: number;
        }
      ).items
        .map((i) => i.slug)
        .sort();
    expect(await slugs("from=2026-11-30T23:00:00Z&to=2026-12-31T23:00:00Z")).toEqual([
      "first-of-dec",
    ]);
    expect(await slugs("from=2026-11-30T23:00:00Z")).toEqual(["first-of-dec", "first-of-jan"]);
    expect(await slugs("to=2026-11-30T23:00:00Z")).toEqual(["last-of-nov"]);
    const total = (await (
      await call("/admin/capsules?to=2026-11-30T23:00:00Z", editor)
    ).json()) as {
      total: number;
    };
    expect(total.total).toBe(1);
    expect((await call("/admin/capsules?from=nope", editor)).status).toBe(400);
    expect(
      (await call("/admin/capsules?from=2026-12-01T00:00:00Z&to=2026-11-01T00:00:00Z", editor))
        .status,
    ).toBe(400);
  });

  it("counts live published capsules, and those from the current Lagos month", async () => {
    const now = new Date();
    const day = 24 * 3600 * 1000;
    const [monthStart] = lagosMonthRange(lagosMonth(now));
    const mk = (slug: string, status: "draft" | "scheduled" | "published", publishAt: Date) => ({
      title: slug,
      slug,
      body: doc("b"),
      status,
      publishAt,
    });
    await db
      .insert(capsules)
      .values([
        mk("this-month", "published", new Date(monthStart.getTime() + 1000)),
        mk("last-month", "published", new Date(monthStart.getTime() - 1000)),
        mk("older", "published", new Date(monthStart.getTime() - 40 * day)),
        mk("draft", "draft", new Date(monthStart.getTime() + 2000)),
        mk("scheduled", "scheduled", new Date(now.getTime() + 5 * day)),
      ]);
    const res = await call("/admin/capsules/count", editor);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ published: 3, publishedThisMonth: 1 });
    expect((await call("/admin/capsules/count", null)).status).toBe(401);
  });

  it("404s on unknown ids and 400s on malformed ones", async () => {
    const missing = "00000000-0000-4000-8000-000000000000";
    expect((await call(`/admin/capsules/${missing}`, editor, "PATCH", { title: "x" })).status).toBe(
      404,
    );
    expect((await call(`/admin/capsules/${missing}`, admin, "DELETE")).status).toBe(404);
    expect((await call("/admin/capsules/nope", editor)).status).toBe(400);
  });

  it("409s on a duplicate slug", async () => {
    await call("/admin/capsules", editor, "POST", valid());
    expect((await call("/admin/capsules", editor, "POST", valid())).status).toBe(409);
  });
});

describe("validation", () => {
  it.each([
    ["blank title", { title: "  " }],
    ["bad slug", { slug: "Bad_Slug" }],
    ["unknown field", { nope: 1 }],
    ["bad status", { status: "live" }],
    ["bad publishAt", { publishAt: "tomorrow" }],
    ["body not a doc", { body: { type: "paragraph" } }],
    ["body missing", { body: undefined }],
    ["too many decrees", { decrees: Array.from({ length: 21 }, () => "x") }],
    ["blank decree", { decrees: [""] }],
    ["part without series", { partNumber: 1 }],
    ["zero part", { partNumber: 0 }],
    ["bad series id", { seriesId: "x" }],
    ["overlong scripture ref", { scriptureRef: "x".repeat(201) }],
  ])("rejects %s", async (_n, over) => {
    const res = await call("/admin/capsules", editor, "POST", valid(over));
    expect([400, 422]).toContain(res.status);
  });

  it("rejects an unknown series with 422", async () => {
    const res = await call(
      "/admin/capsules",
      editor,
      "POST",
      valid({ seriesId: "00000000-0000-4000-8000-000000000000" }),
    );
    expect(res.status).toBe(422);
  });

  it("rejects an empty patch", async () => {
    const created = (await (await call("/admin/capsules", editor, "POST", valid())).json()) as {
      id: string;
    };
    expect((await call(`/admin/capsules/${created.id}`, editor, "PATCH", {})).status).toBe(400);
  });
});

describe("rich text sanitising", () => {
  it("strips scripts, unknown nodes and unsafe links", () => {
    const out = sanitizeRichText({
      type: "doc",
      onload: "x",
      content: [
        { type: "script", content: [] },
        {
          type: "paragraph",
          attrs: { style: "x" },
          content: [
            {
              type: "text",
              text: "a",
              marks: [
                { type: "link", attrs: { href: "javascript:alert(1)" } },
                { type: "bold" },
                { type: "evil" },
              ],
            },
            {
              type: "text",
              text: "b",
              marks: [{ type: "link", attrs: { href: "https://example.com", onclick: "x" } }],
            },
          ],
        },
      ],
    });
    expect(out).toEqual({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "a", marks: [{ type: "bold" }] },
            {
              type: "text",
              text: "b",
              marks: [{ type: "link", attrs: { href: "https://example.com" } }],
            },
          ],
        },
      ],
    });
  });

  it("is applied on write", async () => {
    const body = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "x", marks: [{ type: "link", attrs: { href: "javascript:x" } }] },
          ],
        },
      ],
    };
    const res = await call("/admin/capsules", editor, "POST", valid({ body }));
    expect(((await res.json()) as { body: unknown }).body).toEqual(doc("x"));
  });
});

describe("public reads never leak drafts or future capsules", () => {
  const base = { body: doc("b") };
  beforeEach(async () => {
    await db.insert(capsules).values([
      {
        ...base,
        title: "Pub",
        slug: "pub",
        status: "published",
        publishAt: new Date("2026-01-10T12:00:00Z"),
      },
      {
        ...base,
        title: "Draft",
        slug: "draft",
        status: "draft",
        publishAt: new Date("2026-01-11T12:00:00Z"),
      },
      {
        ...base,
        title: "Sched",
        slug: "sched",
        status: "scheduled",
        publishAt: new Date("2026-01-12T12:00:00Z"),
      },
      {
        ...base,
        title: "Future",
        slug: "future",
        status: "published",
        publishAt: new Date("2999-01-01T00:00:00Z"),
      },
      {
        ...base,
        title: "Feb",
        slug: "feb",
        status: "published",
        publishAt: new Date("2026-02-01T12:00:00Z"),
      },
    ]);
  });

  it("lists only live published capsules", async () => {
    const list = (await (await call("/capsules", null)).json()) as { slug: string }[];
    expect(list.map((c) => c.slug)).toEqual(["feb", "pub"]);
  });

  it("404s for drafts, scheduled and future by slug", async () => {
    for (const s of ["draft", "sched", "future"]) {
      expect((await call(`/capsules/${s}`, null)).status).toBe(404);
    }
  });

  it("filters by month, date and series", async () => {
    const month = (await (await call("/capsules?month=2026-01", null)).json()) as unknown[];
    expect(month).toHaveLength(1);
    expect((await call("/capsules/date/2026-01-10", null)).status).toBe(200);
    expect((await call("/capsules/date/2026-01-11", null)).status).toBe(404);
    expect(await (await call("/capsules?series=none", null)).json()).toEqual([]);
    expect((await call("/capsules?month=2026-13", null)).status).toBe(400);
    expect((await call("/capsules?month=2026-01&date=2026-01-10", null)).status).toBe(400);
  });

  it("does not expose admin endpoints publicly", async () => {
    expect((await call("/admin/capsules", null)).status).toBe(401);
  });
});

describe("public /capsules/:slug/neighbours", () => {
  const base = { body: doc("b") };
  const at = (slug: string, status: "published" | "draft", iso: string) => ({
    ...base,
    title: slug,
    slug,
    status,
    publishAt: new Date(iso),
  });
  type Link = { slug: string; displayDate: string } | null;
  const get = async (slug: string) =>
    (await (await call(`/capsules/${slug}/neighbours`, null)).json()) as { prev: Link; next: Link };

  it("skips drafts and future capsules, and is null at either end", async () => {
    await db
      .insert(capsules)
      .values([
        at("a", "published", "2026-01-10T12:00:00Z"),
        at("b-draft", "draft", "2026-01-11T12:00:00Z"),
        at("c", "published", "2026-01-12T12:00:00Z"),
        at("d-future", "published", "2999-01-01T00:00:00Z"),
      ]);
    expect(await get("a")).toMatchObject({
      prev: null,
      next: { slug: "c", displayDate: "2026-01-12" },
    });
    expect(await get("c")).toMatchObject({ prev: { slug: "a" }, next: null });
  });
  it("404s for an unknown or unpublished slug", async () => {
    await db.insert(capsules).values(at("b-draft", "draft", "2026-01-11T12:00:00Z"));
    expect((await call("/capsules/b-draft/neighbours", null)).status).toBe(404);
    expect((await call("/capsules/nope/neighbours", null)).status).toBe(404);
  });
});

describe("public /capsules/latest", () => {
  it("404s with the shared not-found shape", async () => {
    const res = await call("/capsules/latest", null);
    expect(res.status).toBe(404);
    expect(((await res.json()) as { error: { message: string } }).error.message).toBe(
      "capsule not found",
    );
  });
});

describe("series", () => {
  it("supports CRUD and public reads", async () => {
    const res = await call("/admin/series", editor, "POST", { title: "Faith", slug: "faith" });
    expect(res.status).toBe(201);
    const s = (await res.json()) as { id: string };
    expect(
      (await call("/admin/series", editor, "POST", { title: "Faith", slug: "faith" })).status,
    ).toBe(409);
    const adminList = (await (await call("/admin/series?limit=1", editor)).json()) as {
      items: unknown[];
      total: number;
    };
    expect([adminList.items.length, adminList.total]).toEqual([1, 1]);
    // Hidden while it has no live capsule.
    expect((await call("/series/faith", null)).status).toBe(404);
    expect(await (await call("/series", null)).json()).toEqual([]);
    await call("/admin/capsules", admin, "POST", valid({ seriesId: s.id, status: "draft" }));
    expect(await (await call("/series", null)).json()).toEqual([]);
    await call(
      "/admin/capsules",
      admin,
      "POST",
      valid({
        slug: "live",
        seriesId: s.id,
        status: "published",
        publishAt: "2026-01-01T00:00:00Z",
      }),
    );
    expect((await call("/series/faith", null)).status).toBe(200);
    expect(((await (await call("/series", null)).json()) as unknown[]).length).toBe(1);
    // Summary covers live capsules only (not the draft): one capsule, Lagos day of 2026-01-01 00:00Z.
    expect(await (await call("/series/faith", null)).json()).toMatchObject({
      slug: "faith",
      capsuleCount: 1,
      firstDate: "2026-01-01",
      lastDate: "2026-01-01",
      latestPart: null,
    });
    const patched = await call(`/admin/series/${s.id}`, editor, "PATCH", { description: "d" });
    expect(((await patched.json()) as { description: string }).description).toBe("d");
    expect((await call("/admin/series", editor, "POST", { title: "", slug: "x" })).status).toBe(
      400,
    );
  });

  it("filters capsules by series and detaches them on delete", async () => {
    const s = (await (
      await call("/admin/series", editor, "POST", { title: "F", slug: "f" })
    ).json()) as { id: string };
    const c = (await (
      await call(
        "/admin/capsules",
        editor,
        "POST",
        valid({
          seriesId: s.id,
          partNumber: 2,
          status: "published",
          publishAt: "2026-01-01T00:00:00Z",
        }),
      )
    ).json()) as { id: string };
    expect(((await (await call("/capsules?series=f", null)).json()) as unknown[]).length).toBe(1);

    expect((await call(`/admin/series/${s.id}`, editor, "DELETE")).status).toBe(204);
    const after = (await (await call(`/admin/capsules/${c.id}`, editor)).json()) as {
      seriesId: string | null;
      partNumber: number | null;
    };
    expect(after).toMatchObject({ seriesId: null, partNumber: null });
  });
});

describe("deleting and restoring a capsule", () => {
  const make = async (over: Record<string, unknown> = {}) =>
    ((await (await call("/admin/capsules", admin, "POST", valid(over))).json()) as { id: string })
      .id;
  const live = { status: "published", publishAt: "2026-01-01T00:00:00Z" };
  const listed = async (qs = "") =>
    (
      (await (await call(`/admin/capsules?${qs}`, editor)).json()) as {
        items: { id: string }[];
        total: number;
      }
    ).items.map((i) => i.id);

  it("lets editors and admins delete a capsule of any status", async () => {
    const draft = await make({ slug: "d" });
    const published = await make({ ...live, slug: "p" });
    const scheduled = await make({
      slug: "s",
      status: "scheduled",
      publishAt: "2999-01-01T00:00:00Z",
    });
    expect((await call(`/admin/capsules/${draft}`, editor, "DELETE")).status).toBe(204);
    expect((await call(`/admin/capsules/${published}`, editor, "DELETE")).status).toBe(204);
    expect((await call(`/admin/capsules/${scheduled}`, admin, "DELETE")).status).toBe(204);
    expect((await call(`/admin/capsules/${draft}`, null, "DELETE")).status).toBe(401);
    // Nothing is removed from the table.
    expect(await db.select().from(capsules)).toHaveLength(3);
  });

  it("hides a deleted capsule from the public site, search and the admin list", async () => {
    const id = await make({ ...live, slug: "gone", title: "Harvest of grace" });
    await make({
      slug: "kept",
      title: "Kept",
      status: "published",
      publishAt: "2026-01-02T00:00:00Z",
    });
    expect((await call("/capsules/gone", null)).status).toBe(200);
    expect(
      ((await (await call("/search?q=harvest", null)).json()) as { hits: unknown[] }).hits,
    ).toHaveLength(1);

    expect((await call(`/admin/capsules/${id}`, editor, "DELETE")).status).toBe(204);

    expect((await call("/capsules/gone", null)).status).toBe(404);
    expect((await call("/capsules", null)).status).toBe(200);
    expect(
      ((await (await call("/capsules", null)).json()) as { slug: string }[]).map((c) => c.slug),
    ).toEqual(["kept"]);
    expect(
      ((await (await call("/search?q=harvest", null)).json()) as { hits: unknown[] }).hits,
    ).toHaveLength(0);
    expect(await listed()).not.toContain(id);
    expect(await listed("deleted=true")).toEqual([id]);
    expect((await call(`/admin/capsules/${id}`, editor)).status).toBe(404);
    expect((await call(`/admin/capsules/${id}`, editor, "PATCH", { title: "x" })).status).toBe(404);
    expect(
      (
        (await (await call("/admin/search?q=harvest", editor)).json()) as {
          items: unknown[];
        }
      ).items,
    ).toHaveLength(0);
    const counts = (await (await call("/admin/capsules/count", editor)).json()) as {
      published: number;
    };
    expect(counts.published).toBe(1);
  });

  it("sends the deleted capsule's address to /capsules until it is restored", async () => {
    const id = await make({ ...live, slug: "gone" });
    const rules = async () =>
      (await (await call("/redirects", null)).json()) as {
        from: string;
        to: string;
        status: number;
      }[];
    expect(await rules()).toEqual([]);
    await call(`/admin/capsules/${id}`, editor, "DELETE");
    expect(await rules()).toEqual([{ from: "/capsules/gone", to: "/capsules", status: 302 }]);
    await call(`/admin/capsules/${id}/restore`, editor, "POST");
    expect(await rules()).toEqual([]);
  });

  it("restores a capsule exactly as it was and logs both actions", async () => {
    const id = await make({ ...live, slug: "back", title: "Back again" });
    const before = (await (await call(`/admin/capsules/${id}`, admin)).json()) as Record<
      string,
      unknown
    >;
    await call(`/admin/capsules/${id}`, editor, "DELETE");
    const res = await call(`/admin/capsules/${id}/restore`, editor, "POST");
    expect(res.status).toBe(200);
    const after = (await (await call(`/admin/capsules/${id}`, admin)).json()) as Record<
      string,
      unknown
    >;
    const strip = (r: Record<string, unknown>) => ({ ...r, updatedAt: undefined });
    const b = strip(before);
    const a = strip(after);
    expect(a).toEqual(b);
    expect((await call("/capsules/back", null)).status).toBe(200);
    expect(await listed()).toContain(id);
    const log = (await db.select().from(activityLog)).filter((r) => r.entityId === id);
    expect(
      log
        .filter((r) => r.action === "delete" || r.action === "restore")
        .map((r) => r.action)
        .sort(),
    ).toEqual(["delete", "restore"]);
    expect(log.find((r) => r.action === "restore")).toMatchObject({ title: "Back again" });
  });

  it("frees the Lagos day while deleted and refuses a restore onto a taken day", async () => {
    const first = await make({ ...live, slug: "a" });
    await call(`/admin/capsules/${first}`, editor, "DELETE");
    const second = await make({ ...live, slug: "b" });
    expect(second).toBeTruthy();
    const res = await call(`/admin/capsules/${first}/restore`, editor, "POST");
    expect(res.status).toBe(409);
    expect(await listed("deleted=true")).toEqual([first]);
  });

  it("restores a scheduled capsule whose time has passed as a draft", async () => {
    const id = await make({ slug: "late", status: "scheduled", publishAt: "2999-01-01T00:00:00Z" });
    await call(`/admin/capsules/${id}`, editor, "DELETE");
    await db.update(capsules).set({ publishAt: new Date("2020-01-01T00:00:00Z") });
    const res = (await (await call(`/admin/capsules/${id}/restore`, editor, "POST")).json()) as {
      status: string;
    };
    expect(res.status).toBe("draft");
  });

  it("never publishes a deleted scheduled capsule", async () => {
    const id = await make({ slug: "sch", status: "scheduled", publishAt: "2999-01-01T00:00:00Z" });
    await call(`/admin/capsules/${id}`, editor, "DELETE");
    await db.update(capsules).set({ publishAt: new Date("2020-01-01T00:00:00Z") });
    const { publishDueCapsules, createCapsuleEvents } = await import("./capsule-publishing.js");
    expect(await publishDueCapsules(db, createCapsuleEvents())).toHaveLength(0);
  });

  it("answers 404 for a missing capsule", async () => {
    const missing = "00000000-0000-4000-8000-000000000000";
    expect((await call(`/admin/capsules/${missing}`, admin, "DELETE")).status).toBe(404);
    expect((await call(`/admin/capsules/${missing}/restore`, admin, "POST")).status).toBe(404);
  });
});

describe("publish permission for a writer without it", () => {
  const original = rolePermissions.editor;
  const live = { status: "published", publishAt: "2026-01-01T00:00:00Z" };
  beforeEach(() => {
    rolePermissions.editor = ["content:read", "content:write"];
    return () => {
      rolePermissions.editor = original;
    };
  });

  async function make(over: Record<string, unknown>) {
    const res = await call("/admin/capsules", admin, "POST", valid(over));
    return ((await res.json()) as { id: string }).id;
  }

  it("may create and edit drafts", async () => {
    expect((await call("/admin/capsules", editor, "POST", valid())).status).toBe(201);
    const id = await make({ slug: "d" });
    expect(
      (
        await call(`/admin/capsules/${id}`, editor, "PATCH", {
          title: "T",
          publishAt: "2026-03-01T00:00:00Z",
        })
      ).status,
    ).toBe(200);
    expect((await call(`/admin/capsules/${id}`, editor, "DELETE")).status).toBe(204);
  });

  it("cannot create a non-draft or move a draft out of draft", async () => {
    expect((await call("/admin/capsules", editor, "POST", valid(live))).status).toBe(403);
    const id = await make({ slug: "d" });
    expect(
      (await call(`/admin/capsules/${id}`, editor, "PATCH", { status: "scheduled" })).status,
    ).toBe(403);
  });

  it("cannot edit, reschedule or delete published or scheduled capsules", async () => {
    for (const status of ["published", "scheduled"]) {
      const publishAt = status === "scheduled" ? "2999-01-01T00:00:00Z" : live.publishAt;
      const id = await make({ ...live, publishAt, status, slug: status });
      for (const patch of [
        { title: "x" },
        { publishAt: "2027-01-01T00:00:00Z" },
        { status: "draft" },
      ]) {
        expect((await call(`/admin/capsules/${id}`, editor, "PATCH", patch)).status).toBe(403);
      }
      expect((await call(`/admin/capsules/${id}`, editor, "DELETE")).status).toBe(403);
      expect((await call(`/admin/capsules/${id}`, admin, "PATCH", { title: "ok" })).status).toBe(
        200,
      );
    }
  });
});

describe("one capsule per Lagos day", () => {
  const sched = (slug: string, publishAt: string, status = "scheduled") =>
    call("/admin/capsules", admin, "POST", valid({ slug, publishAt, status }));
  const idOf = async (res: Response) => ((await res.json()) as { id: string }).id;

  it("rejects a second scheduled capsule on the same Lagos day", async () => {
    expect((await sched("a", "2099-05-10T08:00:00Z")).status).toBe(201);
    const res = await sched("b", "2099-05-10T20:00:00Z");
    expect(res.status).toBe(409);
    expect(JSON.stringify(await res.json())).toContain("10 May 2099");
  });

  it("treats 23:00 UTC as the next Lagos day", async () => {
    expect((await sched("a", "2099-05-10T22:59:59Z")).status).toBe(201);
    // 23:00 UTC is 00:00 Lagos on the 11th: a different day.
    expect((await sched("b", "2099-05-10T23:00:00Z")).status).toBe(201);
    // 22:00 UTC on the 10th is still the 10th in Lagos, so it collides with "a".
    expect((await sched("c", "2099-05-10T22:00:00Z")).status).toBe(409);
    // 22:30 UTC on the 11th is the 11th in Lagos, so it collides with "b".
    expect((await sched("d", "2099-05-11T22:30:00Z")).status).toBe(409);
  });

  it("allows drafts on an occupied day but not scheduling them there", async () => {
    await sched("a", "2099-05-10T08:00:00Z");
    const draft = await call(
      "/admin/capsules",
      admin,
      "POST",
      valid({ slug: "d", publishAt: "2099-05-10T09:00:00Z" }),
    );
    expect(draft.status).toBe(201);
    const id = await idOf(draft);
    const res = await call(`/admin/capsules/${id}`, admin, "PATCH", { status: "scheduled" });
    expect(res.status).toBe(409);
  });

  it("rejects rescheduling onto an occupied day, allows a free day and same-day moves", async () => {
    await sched("a", "2099-05-10T08:00:00Z");
    const id = await idOf(await sched("b", "2099-05-12T08:00:00Z"));
    const patch = (publishAt: string) =>
      call(`/admin/capsules/${id}`, admin, "PATCH", { publishAt });
    expect((await patch("2099-05-10T10:00:00Z")).status).toBe(409);
    expect((await patch("2099-05-12T15:00:00Z")).status).toBe(200);
    expect((await patch("2099-05-13T08:00:00Z")).status).toBe(200);
  });

  it("enforces the rule in the database too", async () => {
    await db.insert(capsules).values({
      title: "x",
      slug: "x",
      body: doc("x") as never,
      status: "scheduled",
      publishAt: new Date("2099-05-10T08:00:00Z"),
    });
    await expect(
      db.insert(capsules).values({
        title: "y",
        slug: "y",
        body: doc("y") as never,
        status: "published",
        publishAt: new Date("2099-05-10T21:00:00Z"),
      }),
    ).rejects.toThrow();
  });
});
