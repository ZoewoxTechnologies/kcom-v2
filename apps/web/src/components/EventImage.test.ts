import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { describe, expect, it } from "vitest";
import EventImage from "./EventImage.astro";

const render = async (props: Record<string, unknown>) =>
  (await AstroContainer.create()).renderToString(EventImage, { props });

const base = {
  alt: "Poster",
  name: "Best Divine Visitation",
  ratio: 16 / 9,
  widths: [480],
  sizes: "50vw",
};

describe("EventImage", () => {
  it("shows the image over a blurred copy and links to the original when asked", async () => {
    const html = await render({ ...base, src: "https://example.org/poster.jpg", link: true });
    expect(html).toContain('href="https://example.org/poster.jpg"');
    expect(html).toContain("backdrop");
    expect(html).toContain("opens full size in a new tab");
    expect(html).not.toContain("monogram");
  });

  it("keeps the slot with the monogram placeholder when there is no image", async () => {
    const html = await render({ ...base, src: null, link: true });
    expect(html).toContain("monogram");
    expect(html).toContain(">BD<");
    expect(html).toContain("aspect-ratio: 1.77");
    expect(html).not.toContain("href=");
    expect(html).not.toContain("backdrop");
  });
});
