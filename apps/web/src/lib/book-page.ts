import { downloadUrl } from "@kcom/media";
import type { Book } from "./data/types";
import type { SitemapEntry } from "./seo";

/** Where a book's own page lives. */
export const bookPath = (b: Pick<Book, "slug">) => `/books/${encodeURIComponent(b.slug)}`;

/** Sitemap entries for every book page. */
export const bookSitemapEntries = (books: Pick<Book, "slug">[]): SitemapEntry[] =>
  books.map((b) => ({ path: bookPath(b) }));

/**
 * The buttons on a book's own page: at most two, each only when its link exists. "How to get a
 * copy" is primary; "Download PDF" is secondary beside it and primary when it stands alone. The
 * PDF link asks Cloudinary to send the file as an attachment, so it downloads instead of opening.
 */
export const bookButtons = (b: Pick<Book, "purchaseUrl" | "pdfUrl">) => {
  const out: { label: string; href: string; variant: "primary" | "secondary" }[] = [];
  if (b.purchaseUrl)
    out.push({ label: "How to get a copy", href: b.purchaseUrl, variant: "primary" });
  if (b.pdfUrl)
    out.push({
      label: "Download PDF",
      href: downloadUrl(b.pdfUrl),
      variant: b.purchaseUrl ? "secondary" : "primary",
    });
  return out;
};
