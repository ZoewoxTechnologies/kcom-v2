import { eq, inArray } from "drizzle-orm";
import { books, type CapsuleDb } from "@kcom/db";
import type { BookRecord } from "./books.ts";
import type { KindCounts } from "./import.ts";

export interface BookImportOptions {
  /** Re-import only books whose legacy node changed after this instant. */
  since?: Date;
  /** Run everything, then roll back. */
  dryRun?: boolean;
}

export interface BookImportResult extends KindCounts {
  /** Rows in the database that came from the legacy site, after the run. */
  inDatabase: number;
}

class DryRun extends Error {}

/**
 * Writes the legacy books. A book is matched on its legacy node id and inserted only when missing.
 * An existing one is touched only when its legacy node changed after `since`, apart from filling in
 * an empty cover, so editors' changes survive a rerun. A slug held by a book that did not come from
 * this node (an editor's own, or another legacy node) stops the run before anything is written.
 */
export async function importBooks(
  db: CapsuleDb,
  input: { books: BookRecord[]; coverUrls?: Map<string, string> },
  options: BookImportOptions = {},
): Promise<BookImportResult> {
  const { since, dryRun = false } = options;
  let result: BookImportResult | undefined;
  try {
    await db.transaction(async (tx) => {
      const existing = await tx.select().from(books);
      const byNid = new Map(
        existing.filter((b) => b.legacyNid !== null).map((b) => [b.legacyNid!, b]),
      );
      const bySlug = new Map(existing.map((b) => [b.slug, b]));

      const clashes: string[] = [];
      const seen = new Map<string, number>();
      for (const b of input.books) {
        const other = seen.get(b.slug);
        if (other !== undefined)
          clashes.push(`"${b.slug}" used by legacy nodes ${other} and ${b.legacyNid}`);
        seen.set(b.slug, b.legacyNid);
        const held = bySlug.get(b.slug);
        if (held && held.legacyNid !== b.legacyNid)
          clashes.push(
            `"${b.slug}" (legacy node ${b.legacyNid}) is already held by ${held.legacyNid === null ? "a book with no legacy node id" : `legacy node ${held.legacyNid}`}`,
          );
      }
      if (clashes.length > 0)
        throw new Error(`Slug clash, nothing was imported: ${clashes.join("; ")}`);

      const counts: KindCounts = { inserted: 0, updated: 0, unchanged: 0 };
      for (const b of input.books) {
        const cover = input.coverUrls?.get(b.slug);
        const row = byNid.get(b.legacyNid);
        if (!row) {
          await tx.insert(books).values({
            legacyNid: b.legacyNid,
            slug: b.slug,
            title: b.title,
            description: b.description as (typeof books.$inferInsert)["description"],
            position: b.position,
            publishedYear: b.publishedYear,
            status: "published",
            publishAt: b.publishAt,
            coverUrl: cover ?? null,
            createdAt: b.createdAt,
            updatedAt: b.updatedAt,
          });
          counts.inserted++;
        } else if (since && b.updatedAt > since) {
          await tx
            .update(books)
            .set({
              title: b.title,
              description: b.description as (typeof books.$inferInsert)["description"],
              position: b.position,
              publishedYear: b.publishedYear,
              publishAt: b.publishAt,
              updatedAt: b.updatedAt,
              ...(cover ? { coverUrl: cover } : {}),
            })
            .where(eq(books.id, row.id));
          counts.updated++;
        } else if (cover && !row.coverUrl) {
          await tx.update(books).set({ coverUrl: cover }).where(eq(books.id, row.id));
          counts.updated++;
        } else counts.unchanged++;
      }

      const nids = input.books.map((b) => b.legacyNid);
      const inDatabase =
        nids.length === 0
          ? 0
          : (
              await tx
                .select({ n: books.legacyNid })
                .from(books)
                .where(inArray(books.legacyNid, nids))
            ).length;
      result = { ...counts, inDatabase };
      if (dryRun) throw new DryRun();
    });
  } catch (e) {
    if (!(e instanceof DryRun)) throw e;
  }
  return result!;
}
