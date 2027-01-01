import { afterEach, describe, expect, it, vi } from "vitest";
import { publicUrl } from "./site-origin";

describe("publicUrl", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("uses the configured site address and drops the request's query string", () => {
    vi.stubEnv("PUBLIC_SITE_URL", "https://site.org/");
    const request = new URL("http://localhost:8080/capsules/peace?utm_source=x");
    expect(publicUrl("/capsules/peace", request)).toBe("https://site.org/capsules/peace");
  });
});
