import { describe, expect, it } from "vitest";
import { aboutLinks } from "./about";

describe("about", () => {
  it("links both pages", () => {
    expect(aboutLinks.map((l) => l.href)).toEqual(["/about", "/about/team"]);
  });
});
