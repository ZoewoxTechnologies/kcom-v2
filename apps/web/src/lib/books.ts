import { downloadUrl } from "@kcom/media";
import { bookKinds, type Book, type BookKind } from "./data/types";

export const kindFilters = [
  { value: "", label: "All" },
  ...bookKinds.map((k) => ({
    value: k,
    label: k === "Book" ? "Books" : k === "Mini-book" ? "Mini-books" : "New Year messages",
  })),
] as const;

/** Valid kind from a query value, or null for "all". */
export const parseKind = (v: string | null): BookKind | null =>
  bookKinds.find((k) => k === v) ?? null;

/** Filter only appears when books carry a kind. */
export const hasKinds = (books: Book[]) => books.some((b) => b.kind);

/** The book to feature: the first one people can get. */
export const featuredBook = (books: Book[]): Book | null =>
  books.find((b) => b.purchaseUrl) ?? books[0] ?? null;

/** Where a book's own page lives. */
export const bookPath = (b: Pick<Book, "slug">) => `/books/${encodeURIComponent(b.slug)}`;

/**
 * The buttons on a book's own page: at most two, each only when its link exists. "How to get a
 * copy" is primary; "Download PDF" is secondary beside it and primary when it stands alone. The
 * PDF link asks Cloudinary to send the file as an attachment named after the book, so it downloads
 * instead of opening.
 */
export const bookButtons = (b: Pick<Book, "title" | "purchaseUrl" | "pdfUrl">) => {
  const out: { label: string; href: string; variant: "primary" | "secondary" }[] = [];
  if (b.purchaseUrl)
    out.push({ label: "How to get a copy", href: b.purchaseUrl, variant: "primary" });
  if (b.pdfUrl)
    out.push({
      label: "Download PDF",
      href: downloadUrl(b.pdfUrl, b.title),
      variant: b.purchaseUrl ? "secondary" : "primary",
    });
  return out;
};

/** The small line under a book: its kind and year, when it has them. */
export const bookMeta = (b: Pick<Book, "kind" | "publishedYear">) =>
  [b.kind, b.publishedYear].filter(Boolean).join(" · ");
