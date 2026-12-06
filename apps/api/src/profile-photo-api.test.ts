import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { users } from "@kcom/db";
import { createTestDb } from "@kcom/db/test-db";
import { imageUploadConfig } from "@kcom/media";
import { createApp } from "./app.js";
import { seedUser } from "./seed-users.js";

const PASSWORD = "correct horse battery";
const ORIGIN = "http://admin.test";
const cloudinary = { cloudName: "demo", apiKey: "key123", apiSecret: "secret456" };
const SECURE_URL = "https://res.cloudinary.com/demo/image/upload/v9/kcom/avatars/u.jpg";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);

let app: ReturnType<typeof createApp>;
let db: Awaited<ReturnType<typeof createTestDb>>;
let editor: string;
let fetchMock: ReturnType<typeof vi.fn>;

async function signIn(email: string) {
  const res = await app.request("/api/auth/sign-in/email", {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN, "x-forwarded-for": "10.0.0.4" },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  return res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
}

const editorImage = async () =>
  (
    await db
      .select({ image: users.image })
      .from(users)
      .where(eq(users.email, "editor@example.test"))
  )[0]!.image;

function put(file: Blob | null, cookie: string | null = editor) {
  const form = new FormData();
  if (file) form.append("file", file, "photo");
  return app.request("/admin/profile/photo", {
    method: "PUT",
    headers: { origin: ORIGIN, ...(cookie ? { cookie } : {}) },
    body: form,
  });
}

const remove = (cookie: string | null = editor) =>
  app.request("/admin/profile/photo", {
    method: "DELETE",
    headers: { origin: ORIGIN, ...(cookie ? { cookie } : {}) },
  });

beforeEach(async () => {
  db = await createTestDb();
  await seedUser(db, { email: "editor@example.test", password: PASSWORD, role: "editor" });
  app = createApp(db, {
    corsOrigins: [ORIGIN],
    auth: { secret: "x".repeat(40), baseURL: "http://api.test" },
    cloudinary,
  });
  editor = await signIn("editor@example.test");
  // Stubbed after sign-in so only Cloudinary calls reach the mock.
  fetchMock = vi.fn(async () => Response.json({ secure_url: SECURE_URL, result: "ok" }));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("profile photo upload", () => {
  it("rejects unauthenticated requests", async () => {
    expect((await put(new Blob([PNG], { type: "image/png" }), null)).status).toBe(401);
    expect((await remove(null)).status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("uploads a square, face-cropped photo and saves it on the user", async () => {
    const res = await put(new Blob([PNG], { type: "image/png" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ image: SECURE_URL });
    expect(await editorImage()).toBe(SECURE_URL);

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0]! as [string, RequestInit];
    expect(url).toBe("https://api.cloudinary.com/v1_1/demo/image/upload");
    const sent = init.body as FormData;
    const [user] = await db.select().from(users).where(eq(users.email, "editor@example.test"));
    expect(sent.get("public_id")).toBe(`kcom/avatars/${user!.id}`);
    expect(sent.get("transformation")).toBe("c_fill,g_face,w_512,h_512");
    expect(sent.get("overwrite")).toBe("true");
    expect(sent.get("api_key")).toBe("key123");
    // A hung Cloudinary request is abandoned rather than holding the API.
    expect(init.signal).toBeInstanceOf(AbortSignal);

    const signed = [
      "context",
      "invalidate",
      "overwrite",
      "public_id",
      "timestamp",
      "transformation",
    ]
      .map((k) => `${k}=${sent.get(k)}`)
      .join("&");
    expect(sent.get("signature")).toBe(
      createHash("sha1").update(`${signed}secret456`).digest("hex"),
    );
  });

  it("accepts JPEG", async () => {
    expect((await put(new Blob([JPEG], { type: "image/jpeg" }))).status).toBe(200);
  });

  it("rejects unsupported types", async () => {
    const res = await put(new Blob(["GIF89a......"], { type: "image/gif" }));
    expect(res.status).toBe(422);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects a file whose bytes do not match its type", async () => {
    const res = await put(new Blob(["<svg></svg>.."], { type: "image/png" }));
    expect(res.status).toBe(422);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await editorImage()).toBeNull();
  });

  it("rejects files over the size limit", async () => {
    const big = new Uint8Array(imageUploadConfig.maxBytes + 1);
    big.set(PNG);
    const res = await put(new Blob([big], { type: "image/png" }));
    expect(res.status).toBe(422);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects a request with no file", async () => {
    expect((await put(null)).status).toBe(400);
  });

  it("keeps the old photo when Cloudinary fails", async () => {
    await db.update(users).set({ image: "https://old.example/a.png" });
    fetchMock.mockResolvedValueOnce(Response.json({ error: { message: "bad" } }, { status: 400 }));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const res = await put(new Blob([PNG], { type: "image/png" }));
    expect(res.status).toBe(500);
    expect(await editorImage()).toBe("https://old.example/a.png");
  });

  it("is unavailable without Cloudinary settings", async () => {
    app = createApp(db, {
      corsOrigins: [ORIGIN],
      auth: { secret: "x".repeat(40), baseURL: "http://api.test" },
    });
    expect((await put(new Blob([PNG], { type: "image/png" }))).status).toBe(503);
  });
});

describe("profile photo removal", () => {
  it("deletes the photo on Cloudinary and clears the user's image", async () => {
    await put(new Blob([PNG], { type: "image/png" }));
    fetchMock.mockClear();
    const res = await remove();
    expect(res.status).toBe(204);
    expect(await editorImage()).toBeNull();
    const [url, init] = fetchMock.mock.calls[0]! as [string, RequestInit];
    expect(url).toBe("https://api.cloudinary.com/v1_1/demo/image/destroy");
    expect((init.body as FormData).get("public_id")).toMatch(/^kcom\/avatars\//);
  });

  it("still clears the image when the Cloudinary delete fails", async () => {
    await db.update(users).set({ image: SECURE_URL });
    fetchMock.mockResolvedValueOnce(new Response("nope", { status: 500 }));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect((await remove()).status).toBe(204);
    expect(await editorImage()).toBeNull();
  });
});
