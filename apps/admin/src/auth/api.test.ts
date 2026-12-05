import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../api/client";
import { removeProfilePhoto, uploadProfilePhoto } from "./api";

const PHOTO = "https://res.cloudinary.com/demo/image/upload/v1/kcom/avatars/u.jpg";

afterEach(() => vi.unstubAllGlobals());

describe("profile photo api", () => {
  it("uploads the file as multipart and returns the photo URL", async () => {
    const fetchMock = vi.fn(async () => Response.json({ image: PHOTO }));
    vi.stubGlobal("fetch", fetchMock);
    const file = new File(["x"], "me.png", { type: "image/png" });
    await expect(uploadProfilePhoto(file)).resolves.toBe(PHOTO);
    const [url, init] = fetchMock.mock.calls[0]! as unknown as [string, RequestInit];
    expect(url).toMatch(/\/admin\/profile\/photo$/);
    expect(init.method).toBe("PUT");
    expect(init.credentials).toBe("include");
    // No explicit content type: the browser adds the multipart boundary.
    expect(init.headers).toBeUndefined();
    expect((init.body as FormData).get("file")).toBe(file);
  });

  it("throws the API's error code on failure", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({ error: { code: "unsupported_type", message: "nope" } }, { status: 422 }),
      ),
    );
    const err = await uploadProfilePhoto(new File(["x"], "a.png", { type: "image/png" })).catch(
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 422, code: "unsupported_type" });
  });

  it("removes with DELETE", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    await removeProfilePhoto();
    const [url, init] = fetchMock.mock.calls[0]! as unknown as [string, RequestInit];
    expect(url).toMatch(/\/admin\/profile\/photo$/);
    expect(init.method).toBe("DELETE");
  });
});
