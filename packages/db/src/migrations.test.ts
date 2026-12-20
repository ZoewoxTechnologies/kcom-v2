import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const full = fileURLToPath(new URL("../migrations", import.meta.url));

describe("migrator", () => {
  it("applies homepage sections on top of a database already at 0004", async () => {
    const dir = mkdtempSync(join(tmpdir(), "kcom-migrations-"));
    try {
      // A copy of the folder as it was before the homepage sections migration.
      cpSync(full, dir, { recursive: true });
      const journalPath = join(dir, "meta", "_journal.json");
      const journal = JSON.parse(readFileSync(journalPath, "utf8")) as {
        entries: { tag: string }[];
      };
      const target = journal.entries.findIndex((e) => e.tag === "0005_homepage_sections");
      expect(target).toBeGreaterThan(0);
      writeFileSync(
        journalPath,
        JSON.stringify({ ...journal, entries: journal.entries.slice(0, target) }),
      );

      const pg = new PGlite();
      const db = drizzle(pg);
      await migrate(db, { migrationsFolder: dir });
      const before = await pg.query("select to_regclass('public.homepage_sections') as t");
      expect(before.rows[0]).toEqual({ t: null });

      await migrate(db, { migrationsFolder: full });
      const after = await pg.query("select key from homepage_sections order by position");
      expect(after.rows.map((r) => (r as { key: string }).key)).toEqual([
        "todays_capsule",
        "current_series",
        "past_series",
        "blog",
        "events_books",
        "email_signup",
      ]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  it("rewrites the old ministry name in stored copy and leaves visitor messages alone", async () => {
    const dir = mkdtempSync(join(tmpdir(), "kcom-migrations-"));
    try {
      cpSync(full, dir, { recursive: true });
      const journalPath = join(dir, "meta", "_journal.json");
      const journal = JSON.parse(readFileSync(journalPath, "utf8")) as {
        entries: { tag: string }[];
      };
      const target = journal.entries.findIndex((e) => e.tag === "0022_ministry_name_singular");
      expect(target).toBeGreaterThan(0);
      writeFileSync(
        journalPath,
        JSON.stringify({ ...journal, entries: journal.entries.slice(0, target) }),
      );

      const pg = new PGlite();
      const db = drizzle(pg);
      await migrate(db, { migrationsFolder: dir });

      const old = "Kingdom Capstone Outreach Ministries";
      await pg.query("insert into site_settings (id, site_name) values (1, $1)", [old]);
      await pg.query(
        "insert into pages (title, slug, status, seo_description) values ('Old', 'old-copy', 'published', $1)",
        [`About ${old}`],
      );
      await pg.query("insert into team_members (name, position, bio) values ('T', 99, $1::jsonb)", [
        JSON.stringify({ type: "doc", content: [{ type: "text", text: `Of ${old}.` }] }),
      ]);
      await pg.query(
        "insert into contact_messages (name, email, topic, message) values ('V', 'v@example.org', 'partnership', $1)",
        [`I love ${old}`],
      );
      const count = async () =>
        (
          await pg.query<{ n: number }>(
            `select (
              (select count(*) from site_settings where site_name like '%Ministries%') +
              (select count(*) from pages where seo_description like '%Ministries%') +
              (select count(*) from team_members where bio::text like '%Ministries%') +
              (select count(*) from page_sections where props::text like '%Ministries%')
            )::int as n`,
          )
        ).rows[0]!.n;
      expect(await count()).toBeGreaterThanOrEqual(3);

      await migrate(db, { migrationsFolder: full });
      expect(await count()).toBe(0);
      const site = await pg.query<{ site_name: string }>("select site_name from site_settings");
      expect(site.rows[0]!.site_name).toBe("Kingdom Capstone Outreach Ministry");
      const bio = await pg.query<{ bio: unknown }>(
        "select bio from team_members where position = 99",
      );
      expect(JSON.stringify(bio.rows[0]!.bio)).toContain("Of Kingdom Capstone Outreach Ministry.");
      const msg = await pg.query<{ message: string }>("select message from contact_messages");
      expect(msg.rows[0]!.message).toBe(`I love ${old}`);

      // Running the statement again changes nothing.
      const sql = readFileSync(join(full, "0022_ministry_name_singular.sql"), "utf8");
      await pg.exec(sql);
      expect(await count()).toBe(0);
      const again = await pg.query<{ site_name: string }>("select site_name from site_settings");
      expect(again.rows[0]!.site_name).toBe("Kingdom Capstone Outreach Ministry");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  it("changes the vice president's title to Prof. and is safe to re-run", async () => {
    const dir = mkdtempSync(join(tmpdir(), "kcom-migrations-"));
    try {
      cpSync(full, dir, { recursive: true });
      const journalPath = join(dir, "meta", "_journal.json");
      const journal = JSON.parse(readFileSync(journalPath, "utf8")) as {
        entries: { tag: string }[];
      };
      const target = journal.entries.findIndex((e) => e.tag === "0023_vice_president_title");
      expect(target).toBeGreaterThan(0);
      writeFileSync(
        journalPath,
        JSON.stringify({ ...journal, entries: journal.entries.slice(0, target) }),
      );

      const pg = new PGlite();
      const db = drizzle(pg);
      await migrate(db, { migrationsFolder: dir });
      await pg.query(
        "insert into contact_messages (name, email, topic, message) values ('V', 'v@example.org', 'partnership', 'Thank Dr. Oluwatoyin')",
      );
      const old = async () =>
        (
          await pg.query<{ n: number }>(
            "select count(*)::int as n from team_members where name like 'Dr. Oluwatoyin%' or bio::text like '%Dr. Oluwatoyin%'",
          )
        ).rows[0]!.n;
      expect(await old()).toBeGreaterThan(0);

      await migrate(db, { migrationsFolder: full });
      expect(await old()).toBe(0);
      const row = await pg.query<{ name: string }>(
        "select name from team_members where name like '%Oluwatoyin%'",
      );
      expect(row.rows[0]!.name).toBe("Prof. Oluwatoyin O. Ilesanmi");
      const msg = await pg.query<{ message: string }>("select message from contact_messages");
      expect(msg.rows[0]!.message).toBe("Thank Dr. Oluwatoyin");

      await pg.exec(readFileSync(join(full, "0023_vice_president_title.sql"), "utf8"));
      const again = await pg.query<{ name: string }>(
        "select name from team_members where name like '%Oluwatoyin%'",
      );
      expect(again.rows[0]!.name).toBe("Prof. Oluwatoyin O. Ilesanmi");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
