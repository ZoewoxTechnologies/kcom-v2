import { describe, expect, it } from "vitest";
import { ministryName, ministryNameLines } from "./index";

describe("brand", () => {
  it("splits the name into its two display lines", () => {
    expect(ministryNameLines.join(" ")).toBe(ministryName);
  });
});
