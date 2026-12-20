import { describe, expect, it } from "vitest";
import { bookButtons, bookPath, bookSitemapEntries } from "./book-page";
import { renderSitemap } from "./seo";

const pdf = "https://res.cloudinary.com/demo/raw/upload/v1/abc.pdf";

describe("book page", () => {
  it("links a book to its own page", () => {
    expect(bookPath({ slug: "rock-of-ages" })).toBe("/books/rock-of-ages");
  });
  it("lists every book in the sitemap", () => {
    const entries = bookSitemapEntries([{ slug: "rock-of-ages" }, { slug: "divine-help" }]);
    expect(entries.map((e) => e.path)).toEqual(["/books/rock-of-ages", "/books/divine-help"]);
    expect(renderSitemap("https://example.org", entries)).toContain(
      "<loc>https://example.org/books/rock-of-ages</loc>",
    );
  });
  it("shows only the buttons that have a link", () => {
    expect(bookButtons({ purchaseUrl: null, pdfUrl: null })).toEqual([]);
    expect(bookButtons({ purchaseUrl: "https://buy", pdfUrl: null })).toEqual([
      { label: "How to get a copy", href: "https://buy", variant: "primary" },
    ]);
    expect(bookButtons({ purchaseUrl: null, pdfUrl: pdf }).map((x) => x.variant)).toEqual([
      "primary",
    ]);
  });
  it("makes the copy button primary and the PDF secondary when both show", () => {
    const both = bookButtons({ purchaseUrl: "https://buy", pdfUrl: pdf });
    expect(both.map((x) => [x.label, x.variant])).toEqual([
      ["How to get a copy", "primary"],
      ["Download PDF", "secondary"],
    ]);
  });
  it("sends the PDF as an attachment so it downloads", () => {
    expect(bookButtons({ purchaseUrl: null, pdfUrl: pdf })[0]!.href).toBe(
      "https://res.cloudinary.com/demo/raw/upload/fl_attachment/v1/abc.pdf",
    );
  });
});
