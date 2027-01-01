import { describe, expect, it } from "vitest";
import { bookButtons, bookMeta, bookPath, featuredBook, hasKinds, parseKind } from "./books";
import type { Book } from "./data/types";

const b = (o: Partial<Book>): Book => ({
  slug: "a",
  title: "A",
  description: null,
  descriptionDoc: null,
  coverUrl: null,
  purchaseUrl: null,
  pdfUrl: null,
  publishedYear: null,
  kind: null,
  author: null,
  sampleUrl: null,
  ...o,
});

describe("books", () => {
  it("parses kinds", () => {
    expect(parseKind("Mini-book")).toBe("Mini-book");
    expect(parseKind("x")).toBeNull();
    expect(parseKind(null)).toBeNull();
  });
  it("features a gettable book, else the first", () => {
    expect(featuredBook([b({ slug: "1" }), b({ slug: "2", purchaseUrl: "https://x" })])?.slug).toBe(
      "2",
    );
    expect(featuredBook([b({ slug: "1" })])?.slug).toBe("1");
    expect(featuredBook([])).toBeNull();
  });
  it("shows the filter only with kinds", () => {
    expect(hasKinds([b({})])).toBe(false);
    expect(hasKinds([b({ kind: "Book" })])).toBe(true);
  });
});

const pdf = "https://res.cloudinary.com/demo/raw/upload/v1/abc.pdf";

describe("book page helpers", () => {
  it("links a book to its own page", () => {
    expect(bookPath({ slug: "rock-of-ages" })).toBe("/books/rock-of-ages");
  });
  it("shows only the buttons that have a link", () => {
    expect(bookButtons({ title: "A", purchaseUrl: null, pdfUrl: null })).toEqual([]);
    expect(bookButtons({ title: "A", purchaseUrl: "https://buy", pdfUrl: null })).toEqual([
      { label: "How to get a copy", href: "https://buy", variant: "primary" },
    ]);
    expect(
      bookButtons({ title: "A", purchaseUrl: null, pdfUrl: pdf }).map((x) => x.variant),
    ).toEqual(["primary"]);
  });
  it("makes the copy button primary and the PDF secondary when both show", () => {
    const both = bookButtons({ title: "A", purchaseUrl: "https://buy", pdfUrl: pdf });
    expect(both.map((x) => [x.label, x.variant])).toEqual([
      ["How to get a copy", "primary"],
      ["Download PDF", "secondary"],
    ]);
  });
  it("sends the PDF as an attachment named after the book", () => {
    expect(bookButtons({ title: "A", purchaseUrl: null, pdfUrl: pdf })[0]!.href).toBe(
      "https://res.cloudinary.com/demo/raw/upload/fl_attachment:A/v1/abc.pdf",
    );
  });
  it("joins kind and year for the meta line", () => {
    expect(bookMeta({ kind: "Mini-book", publishedYear: 2024 })).toBe("Mini-book · 2024");
    expect(bookMeta({ kind: null, publishedYear: 2024 })).toBe("2024");
    expect(bookMeta({ kind: null, publishedYear: null })).toBe("");
  });
});
