import { slugify } from "@kcom/content";
import type { RawFile, RawNode } from "./extract.ts";
import { decodeEntities, htmlToDoc, type RichDoc, type RichNode } from "./html.ts";
import type { Issue } from "./transform.ts";

export const BOOK_TYPE = "kcom_books";

export interface BookRecord {
  legacyNid: number;
  slug: string;
  title: string;
  description: RichDoc | null;
  /** Legacy order: oldest node first (the 2018 message last). */
  position: number;
  publishedYear: number;
  publishAt: Date;
  createdAt: Date;
  /** Drupal `changed`: compared with `--since` to decide whether a book is re-imported. */
  updatedAt: Date;
  /** Cover as stored in Drupal; uploaded to Cloudinary by `uploadCovers`. */
  cover: RawFile | null;
}

const fromUnix = (s: number) => new Date(s * 1000);

/** Drops the space the legacy HTML leaves at the start of a line after a `<br>`. */
function trimAfterBreaks(node: RichNode): RichNode {
  if (!node.content) return node;
  const content = node.content.map((child, i) =>
    child.type === "text" && node.content![i - 1]?.type === "hardBreak" && child.text
      ? { ...child, text: child.text.trimStart() }
      : trimAfterBreaks(child),
  );
  return { ...node, content };
}

/** The year the book is about: a year in the title ("2018 KCOM New Year Message"), else the node's year. */
const yearOf = (title: string, created: Date) => {
  const m = title.match(/\b(19|20)\d{2}\b/);
  return m ? Number(m[0]) : created.getUTCFullYear();
};

/**
 * Maps legacy book nodes onto the books model. Slugs come from the Drupal alias. The legacy
 * nodes carry no author, price or buy link, so those columns stay empty; the PDF is reported.
 */
export function transformBooks(nodes: RawNode[]): { books: BookRecord[]; issues: Issue[] } {
  const books: BookRecord[] = [];
  const issues: Issue[] = [];
  const used = new Set<string>();

  for (const node of nodes.filter((n) => n.type === BOOK_TYPE).sort((a, b) => a.nid - b.nid)) {
    const issue = (level: Issue["level"], code: string, detail?: string) =>
      issues.push({ nid: node.nid, title: node.title, level, code, ...(detail ? { detail } : {}) });

    const html = node.fields.body?.[0]?.body_value;
    let description: RichDoc | null = null;
    if (typeof html === "string") {
      const doc = htmlToDoc(html, (code, detail) =>
        issue(
          "warning",
          code,
          code === "image" ? `image dropped: ${detail}` : `link dropped, text kept: ${detail}`,
        ),
      );
      if (doc.content.length > 0) description = trimAfterBreaks(doc) as RichDoc;
    }
    if (!description) issue("warning", "no-description", "legacy node has no body text");

    const title = decodeEntities(node.title).replace(/\s+/g, " ").trim();
    const legacyPath = node.aliases[0] ?? null;
    let slug =
      (legacyPath ? slugify(legacyPath.split("/").pop() ?? "") : "") ||
      slugify(title) ||
      `book-${node.nid}`;
    if (used.has(slug)) {
      issue("warning", "slug-collision", `"${slug}" already used; suffixed with nid`);
      slug = `${slug}-${node.nid}`;
    }
    used.add(slug);

    const coverFid = node.fields.field_book_cover?.[0]?.field_book_cover_fid;
    const cover = typeof coverFid === "number" ? (node.files[String(coverFid)] ?? null) : null;
    if (!cover) issue("warning", "no-cover", "no cover image on the legacy node");

    const pdfFid = node.fields.field_upload_file?.[0]?.field_upload_file_fid;
    const pdf = typeof pdfFid === "number" ? node.files[String(pdfFid)] : undefined;
    if (pdf)
      issue(
        "warning",
        "pdf-not-mapped",
        `no column for the downloadable file: ${pdf.uri ?? pdf.filename}`,
      );

    const created = fromUnix(node.created);
    books.push({
      legacyNid: node.nid,
      slug,
      title,
      description,
      position: books.length,
      publishedYear: yearOf(title, created),
      publishAt: created,
      createdAt: created,
      updatedAt: fromUnix(node.changed || node.created),
      cover,
    });
  }
  return { books, issues };
}
