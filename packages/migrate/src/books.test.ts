import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { books as booksTable } from "@kcom/db";
import { createTestDb } from "@kcom/db/test-db";
import { describe, expect, it } from "vitest";
import { transformBooks } from "./books.ts";
import { coverUrl, findCoverFile, uploadCovers } from "./covers.ts";
import type { RawNode } from "./extract.ts";
import { importBooks } from "./import-books.ts";
import { nodeText } from "./html.ts";
import { buildRedirects } from "./redirects.ts";

const book = (
  nid: number,
  title: string,
  body: string | null,
  over: Partial<RawNode> = {},
): RawNode => ({
  nid,
  vid: nid,
  type: "kcom_books",
  language: "und",
  title,
  created: 1419257976 + nid,
  changed: 1419257976 + nid,
  promote: 0,
  sticky: 0,
  uid: 1,
  aliases: [`content/${title.toLowerCase().replace(/\W+/g, "-")}`],
  fields: {
    ...(body === null ? {} : { body: [{ body_value: body }] }),
    field_book_cover: [{ field_book_cover_fid: nid * 10 }],
    field_upload_file: [{ field_upload_file_fid: nid * 10 + 1 }],
  },
  terms: [],
  files: {
    [String(nid * 10)]: {
      fid: nid * 10,
      filename: `Cover ${nid}.PNG`,
      uri: `private://Cover ${nid}.PNG`,
      filemime: "image/png",
      filesize: 1,
    },
    [String(nid * 10 + 1)]: {
      fid: nid * 10 + 1,
      filename: "b.pdf",
      uri: "private://books/b.pdf",
      filemime: "application/pdf",
      filesize: 1,
    },
  },
  ...over,
});

const nodes = [
  book(1199, "New Year Message", "<p>Praise <em>the Lord</em> &amp; <strong>rejoice</strong></p>"),
  book(28, "Thirty Quotes", null),
  book(29, "Alone With God", '<p class="rtecenter">A <em>quiet</em> place</p>'),
];

describe("transformBooks", () => {
  const { books, issues } = transformBooks(nodes);

  it("keeps legacy order (oldest node first), alias slugs and the year", () => {
    expect(books.map((b) => [b.slug, b.position, b.publishedYear])).toEqual([
      ["thirty-quotes", 0, 2014],
      ["alone-with-god", 1, 2014],
      ["new-year-message", 2, 2014],
    ]);
  });

  it("takes the year from the title and trims the space after a line break", () => {
    const { books: b } = transformBooks([
      book(1200, "2018 Message", "<p>Praise!<br />\r\nWelcome</p>", { created: 1514747660 }),
    ]);
    expect(b[0]!.publishedYear).toBe(2018);
    expect(nodeText(b[0]!.description!.content[0]!)).not.toMatch(/\s{2,}|\n\s/);
    expect(
      b[0]!.description!.content[0]!.content?.find((n) => n.text?.startsWith("Welcome"))?.text,
    ).toBe("Welcome");
  });

  it("keeps emphasis in the description and reports a missing body", () => {
    const alone = books.find((b) => b.slug === "alone-with-god")!;
    expect(nodeText(alone.description!.content[0]!)).toBe("A quiet place");
    expect(alone.description!.content[0]!.content?.[1]?.marks).toEqual([{ type: "italic" }]);
    expect(books[0]!.description).toBeNull();
    expect(issues.some((i) => i.nid === 28 && i.code === "no-description")).toBe(true);
  });

  it("finds the cover and reports the PDF that has no column", () => {
    expect(books[1]!.cover?.filename).toBe("Cover 29.PNG");
    expect(issues.filter((i) => i.code === "pdf-not-mapped")).toHaveLength(3);
  });
});

describe("covers", () => {
  const { books } = transformBooks(nodes);
  const dir = mkdtempSync(join(tmpdir(), "covers-"));
  writeFileSync(join(dir, "cover 29.png"), "x");

  it("matches file names ignoring case", () => {
    expect(findCoverFile(dir, "Cover 29.PNG")).toBe(join(dir, "cover 29.png"));
    expect(findCoverFile(dir, "nope.png")).toBeNull();
    expect(findCoverFile(["/nonexistent", dir], "cover 29.PNG")).toBe(join(dir, "cover 29.png"));
  });

  it("uploads nothing without credentials, only checking the files", async () => {
    const fake = (async () => {
      throw new Error("no network on a dry run");
    }) as unknown as typeof fetch;
    const r = await uploadCovers(books, dir, undefined, fake);
    expect(r.urls.size).toBe(0);
    expect(r.missing).toHaveLength(2);
  });

  it("uploads under kcom/books/<slug> with a stable URL and reports missing files", async () => {
    const calls: { url: string; form: FormData }[] = [];
    const fake = (async (url: string, init: RequestInit) => {
      calls.push({ url, form: init.body as FormData });
      return new Response(JSON.stringify({ format: "png" }), { status: 200 });
    }) as unknown as typeof fetch;
    const r = await uploadCovers(
      books,
      dir,
      { cloudName: "zoewox-technologies", apiKey: "k", apiSecret: "s" },
      fake,
    );
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toContain("/zoewox-technologies/image/upload");
    expect(calls[0]!.form.get("public_id")).toBe("alone-with-god");
    expect(calls[0]!.form.get("folder")).toBe("kcom/books");
    expect(r.urls.get("alone-with-god")).toBe(
      coverUrl("zoewox-technologies", "alone-with-god", "png"),
    );
    expect(r.missing.map((m) => m.slug).sort()).toEqual(["new-year-message", "thirty-quotes"]);
  });
});

describe("redirects", () => {
  it("sends legacy book URLs and node paths to /books", () => {
    const { redirects } = buildRedirects(nodes, [], []);
    expect(redirects.find((r) => r.from === "/content/alone-with-god")?.to).toBe("/books");
    expect(redirects.find((r) => r.from === "/node/1199")?.to).toBe("/books");
  });
});

describe("book import", () => {
  const { books } = transformBooks(nodes);
  const urls = new Map([
    ["alone-with-god", "https://res.cloudinary.com/z/image/upload/kcom/books/alone-with-god.png"],
  ]);

  it("is idempotent and leaves existing books alone without --since", async () => {
    const db = await createTestDb();
    const first = await importBooks(db, { books, coverUrls: urls });
    expect(first).toMatchObject({ inserted: 3, updated: 0, unchanged: 0, inDatabase: 3 });
    expect(await importBooks(db, { books, coverUrls: urls })).toMatchObject({
      inserted: 0,
      updated: 0,
      unchanged: 3,
    });
    expect(await db.select().from(booksTable)).toHaveLength(3);
  });

  it("does not overwrite admin edits, but fills an empty cover and re-imports a changed node", async () => {
    const db = await createTestDb();
    await importBooks(db, { books });
    await db
      .update(booksTable)
      .set({ title: "Edited by an editor" })
      .where(eq(booksTable.slug, "alone-with-god"));

    // Rerun with a cover: only the empty cover is filled; the edited title survives.
    expect(await importBooks(db, { books, coverUrls: urls })).toMatchObject({
      inserted: 0,
      updated: 1,
      unchanged: 2,
    });
    const [alone] = await db.select().from(booksTable).where(eq(booksTable.slug, "alone-with-god"));
    expect(alone).toMatchObject({
      title: "Edited by an editor",
      coverUrl: urls.get("alone-with-god"),
    });

    // An editor's cover is never replaced.
    await db
      .update(booksTable)
      .set({ coverUrl: "https://res.cloudinary.com/z/image/upload/mine.png" })
      .where(eq(booksTable.slug, "alone-with-god"));
    await importBooks(db, { books, coverUrls: urls });
    expect(
      (await db.select().from(booksTable).where(eq(booksTable.slug, "alone-with-god")))[0]!
        .coverUrl,
    ).toContain("mine.png");

    // A node changed after --since is re-imported over the edit.
    const since = new Date(books[1]!.updatedAt.getTime() - 1000);
    expect(await importBooks(db, { books }, { since })).toMatchObject({ updated: 2 });
    expect(
      (await db.select().from(booksTable).where(eq(booksTable.slug, "alone-with-god")))[0]!.title,
    ).toBe("Alone With God");
  });

  it("stops on a slug held by a book the import did not create, and writes nothing", async () => {
    const db = await createTestDb();
    await db.insert(booksTable).values({ slug: "alone-with-god", title: "Editor's own" });
    await expect(importBooks(db, { books })).rejects.toThrow(/"alone-with-god".*no legacy node id/);
    expect(await db.select().from(booksTable)).toHaveLength(1);
    expect((await db.select().from(booksTable))[0]!.title).toBe("Editor's own");
  });

  it("writes nothing on a dry run", async () => {
    const db = await createTestDb();
    expect(await importBooks(db, { books }, { dryRun: true })).toMatchObject({ inserted: 3 });
    expect(await db.select().from(booksTable)).toHaveLength(0);
  });
});
