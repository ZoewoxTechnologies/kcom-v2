import { describe, expect, it } from "vitest";
import { bookButtons, bookPath, featuredBook, hasKinds, parseKind } from "./books";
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
  it("links a book to its own page", () => {
    expect(bookPath({ slug: "rock-of-ages" })).toBe("/books/rock-of-ages");
  });
  it("shows only the buttons that have a link", () => {
    expect(bookButtons(b({}))).toEqual([]);
    expect(bookButtons(b({ purchaseUrl: "https://buy" })).map((x) => [x.label, x.variant])).toEqual(
      [["How to get a copy", "primary"]],
    );
    expect(bookButtons(b({ pdfUrl: "https://f.pdf" })).map((x) => [x.label, x.variant])).toEqual([
      ["Download PDF", "primary"],
    ]);
  });
  it("makes the copy button primary and the PDF secondary when both show", () => {
    const both = bookButtons(b({ purchaseUrl: "https://buy", pdfUrl: "https://f.pdf" }));
    expect(both.map((x) => [x.label, x.variant])).toEqual([
      ["How to get a copy", "primary"],
      ["Download PDF", "secondary"],
    ]);
  });
  it("shows the filter only with kinds", () => {
    expect(hasKinds([b({})])).toBe(false);
    expect(hasKinds([b({ kind: "Book" })])).toBe(true);
  });
});
