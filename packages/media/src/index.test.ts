import { describe, expect, it } from "vitest";
import {
  downloadUrl,
  imageSrcSet,
  imageUrl,
  isCloudinaryImageUrl,
  isCloudinaryPdfUrl,
} from "./index.js";

const url = "https://res.cloudinary.com/demo/image/upload/v123/kcom/a.png";

describe("imageUrl", () => {
  it("defaults to auto format and quality", () => {
    expect(imageUrl(url)).toBe(
      "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto/v123/kcom/a.png",
    );
  });
  it("resizes", () => {
    expect(imageUrl(url, { width: 400, height: 300, fit: "fill", format: "webp" })).toBe(
      "https://res.cloudinary.com/demo/image/upload/c_fill,w_400,h_300,f_webp,q_auto/v123/kcom/a.png",
    );
  });
  it("leaves other URLs alone", () => {
    expect(imageUrl("https://example.org/a.png", { width: 10 })).toBe("https://example.org/a.png");
  });
  it("is not fooled by lookalike hosts", () => {
    for (const bad of [
      "https://evil.test/res.cloudinary.com/image/upload/a.png",
      "https://res.cloudinary.com.evil.test/image/upload/a.png",
      "http://res.cloudinary.com/demo/image/upload/a.png",
    ]) {
      expect(isCloudinaryImageUrl(bad)).toBe(false);
      expect(imageUrl(bad, { width: 10 })).toBe(bad);
    }
  });
  it("pins the cloud name when given", () => {
    expect(isCloudinaryImageUrl(url, "demo")).toBe(true);
    expect(isCloudinaryImageUrl(url, "other")).toBe(false);
    expect(
      isCloudinaryImageUrl("https://res.cloudinary.com/demo-evil/image/upload/a.png", "demo"),
    ).toBe(false);
  });
  it("builds a srcset", () => {
    expect(imageSrcSet(url, [320, 640])).toContain("w_320,f_auto,q_auto/v123/kcom/a.png 320w, ");
  });
});

describe("isCloudinaryPdfUrl", () => {
  const pdf = "https://res.cloudinary.com/demo/raw/upload/v123/kcom/book.pdf";
  it("rejects a raw file that is not a PDF", () => {
    expect(isCloudinaryPdfUrl("https://res.cloudinary.com/demo/raw/upload/v1/a.zip")).toBe(false);
    expect(isCloudinaryPdfUrl("https://res.cloudinary.com/demo/raw/upload/v1/abc")).toBe(false);
    expect(isCloudinaryPdfUrl("https://res.cloudinary.com/demo/raw/upload/v1/a.pdf.exe")).toBe(
      false,
    );
  });
  it("adds fl_attachment once to a PDF link, and leaves other links alone", () => {
    const want = "https://res.cloudinary.com/demo/raw/upload/fl_attachment/v123/kcom/book.pdf";
    expect(downloadUrl(pdf)).toBe(want);
    expect(downloadUrl(want)).toBe(want);
    expect(downloadUrl("https://example.org/a.pdf")).toBe("https://example.org/a.pdf");
  });
  it("names the download, dropping what Cloudinary rejects", () => {
    const flag = (name: string) => downloadUrl(pdf, name).split("/raw/upload/")[1]!.split("/")[0];
    expect(flag("Rock of Ages")).toBe("fl_attachment:Rock%20of%20Ages");
    expect(flag("God's Own: Vol. 1/2, Conqueror’s")).toBe(
      "fl_attachment:Gods%20Own%20Vol%201%202%20Conquerors",
    );
    expect(flag("Ọlọ́run")).toBe("fl_attachment:Olorun");
    expect(flag("'.,/:")).toBe("fl_attachment");
    const named = downloadUrl(pdf, "Rock of Ages");
    expect(downloadUrl(named, "Rock of Ages")).toBe(named);
  });
  it("accepts a raw file URL on Cloudinary only", () => {
    expect(isCloudinaryPdfUrl(pdf)).toBe(true);
    expect(isCloudinaryPdfUrl(url)).toBe(false);
    expect(isCloudinaryPdfUrl("https://evil.test/res.cloudinary.com/raw/upload/a.pdf")).toBe(false);
    expect(isCloudinaryPdfUrl("http://res.cloudinary.com/demo/raw/upload/a.pdf")).toBe(false);
    expect(isCloudinaryPdfUrl("javascript:alert(1)")).toBe(false);
  });
  it("pins the cloud name when given", () => {
    expect(isCloudinaryPdfUrl(pdf, "demo")).toBe(true);
    expect(isCloudinaryPdfUrl(pdf, "other")).toBe(false);
  });
});
