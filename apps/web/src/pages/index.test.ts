import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { describe, expect, it, vi } from "vitest";
import HomePage from "./index.astro";

vi.mock("../lib/data", async () => {
  const { sampleSource } = await import("../lib/data/sample");
  const books = ["First", "Second", "Third", "Fourth"].map((title) => ({
    slug: title.toLowerCase(),
    title,
    coverUrl: null,
  }));
  return { data: { ...sampleSource, listBooks: async () => books } };
});

describe("home page books", () => {
  it("shows the first three books from the data source, each linked to its page", async () => {
    const container = await AstroContainer.create();
    const html = await container.renderToString(HomePage);
    const links = [...html.matchAll(/href="(\/books\/[^"]+)"/g)].map((m) => m[1]);
    expect(links).toEqual(["/books/first", "/books/second", "/books/third"]);
  });
});
