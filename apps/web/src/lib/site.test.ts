import { describe, expect, it } from "vitest";
import { pageTitle } from "./site";
import { ministryName } from "@kcom/brand";

describe("pageTitle", () => {
  it("appends the site name", () => {
    expect(pageTitle("Capsules")).toBe(`Capsules | ${ministryName}`);
    expect(pageTitle()).toBe(ministryName);
  });
});
