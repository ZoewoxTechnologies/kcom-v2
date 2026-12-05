import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { EventDetail } from "./data/types";

const eventBySlug = vi.fn<(slug: string) => Promise<EventDetail | null>>();
// The rest of the layout (header, footer) reads the built-in sample data.
vi.mock("./data", async () => {
  const { sampleSource } = await import("./data/sample");
  return { data: { ...sampleSource, eventBySlug: (s: string) => eventBySlug(s) } };
});

const { default: Page } = await import("../pages/events/[slug].astro");

const event = (startsAt: string, imageUrl: string | null = null): EventDetail => ({
  slug: "conference",
  title: "Prophetic Conference",
  startsAt,
  endsAt: null,
  allDay: false,
  place: "Main hall",
  description: null,
  imageUrl,
  onlineUrl: null,
  programme: null,
  relatedPost: null,
});

const render = async () =>
  (await AstroContainer.create()).renderToString(Page, { params: { slug: "conference" } });

describe("event detail page", () => {
  beforeEach(() => eventBySlug.mockReset());

  it("offers calendar and directions for an upcoming event", async () => {
    eventBySlug.mockResolvedValue(event("2999-03-12T18:00:00Z"));
    const html = await render();
    expect(html).toContain("Add to calendar");
    expect(html).toContain("Get directions");
  });

  it("shows no actions for a past event", async () => {
    eventBySlug.mockResolvedValue(event("2001-03-12T18:00:00Z"));
    const html = await render();
    expect(html).not.toContain("Add to calendar");
    expect(html).not.toContain("Get directions");
    expect(html).not.toContain('class="actions"');
  });

  it("keeps the image slot with a placeholder when there is no poster", async () => {
    eventBySlug.mockResolvedValue(event("2001-03-12T18:00:00Z"));
    expect(await render()).toContain("monogram");
  });

  it("shows the poster in the image slot when there is one", async () => {
    eventBySlug.mockResolvedValue(event("2001-03-12T18:00:00Z", "https://example.org/poster.jpg"));
    const html = await render();
    expect(html).toContain('href="https://example.org/poster.jpg"');
    expect(html).not.toContain("monogram");
  });
});
