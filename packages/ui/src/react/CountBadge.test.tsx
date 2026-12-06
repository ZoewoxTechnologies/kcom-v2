import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { CountBadge } from "./CountBadge";

const html = (count: unknown) =>
  renderToStaticMarkup(<CountBadge count={count as number} label="unread" />);

describe("CountBadge", () => {
  it("renders the count with an accessible label", () => {
    expect(html(3)).toContain("3 unread");
  });
  it("caps large counts", () => {
    expect(html(120)).toContain("99+");
  });
  it.each([0, -1, undefined, null, NaN])("renders nothing for %s", (count) => {
    expect(html(count)).toBe("");
  });
});
