import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDb } from "@kcom/db/test-db";
import { createApp } from "./app.js";
import { seedUser } from "./seed-users.js";
import { noopMailer, type Mailer } from "./mailer.js";
import { checkThenHash } from "./password-breach.js";

const EMAIL = "admin@example.test";
const PASSWORD = "correct horse battery";
const ORIGIN = "http://admin.test";
const BREACHED = "password12345678";
const CLEAN = "a brand new passphrase";
const HIBP = "https://api.pwnedpasswords.com/range/";

const sha1 = (value: string) => createHash("sha1").update(value).digest("hex").toUpperCase();

let app: ReturnType<typeof createApp>;
let resets: string[];
let hibp: ReturnType<typeof vi.fn>;

/** Fake HIBP range API: lists BREACHED's hash suffix plus padding, like the real one. */
function hibpReplies(reply: "ok" | "down" | "unreachable" | "hangs") {
  const realFetch = globalThis.fetch;
  hibp = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (!url.startsWith(HIBP)) return realFetch(input, init);
    if (reply === "unreachable") throw new TypeError("fetch failed");
    if (reply === "hangs") return new Promise<Response>(() => {});
    if (reply === "down") return new Response("unavailable", { status: 503 });
    const hash = sha1(BREACHED);
    const lines = ["0018A45C4D1DEF81644B54AB7F969B88D65:0"];
    if (url.endsWith(hash.slice(0, 5))) lines.push(`${hash.slice(5)}:12345`);
    return new Response(lines.join("\r\n"), { status: 200 });
  });
  vi.stubGlobal("fetch", hibp);
}

beforeEach(async () => {
  const db = await createTestDb();
  await seedUser(db, { email: EMAIL, password: PASSWORD, role: "admin" });
  resets = [];
  const mailer: Mailer = {
    ...noopMailer,
    sendPasswordReset: async (_to, url) => void resets.push(url),
  };
  app = createApp(db, {
    corsOrigins: [ORIGIN],
    auth: {
      secret: "x".repeat(40),
      baseURL: "http://api.test",
      mailer,
      breachCheck: { timeoutMs: 200 },
    },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const post = (path: string, body: unknown, cookie = "") =>
  app.request(`/api/auth${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN, cookie },
    body: JSON.stringify(body),
  });

async function resetTo(newPassword: string) {
  await post("/request-password-reset", { email: EMAIL, redirectTo: `${ORIGIN}/reset-password` });
  const token = new URL(resets.at(-1)!).pathname.split("/").pop();
  return post("/reset-password", { newPassword, token });
}

async function signInCookie() {
  const res = await post("/sign-in/email", { email: EMAIL, password: PASSWORD });
  return res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
}

describe("password breach check", () => {
  it("rejects a breached password on reset with PASSWORD_COMPROMISED", async () => {
    hibpReplies("ok");
    const res = await resetTo(BREACHED);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      error: {
        code: "password_compromised",
        message: "This password has appeared in a data breach. Choose another.",
      },
    });
    expect((await post("/sign-in/email", { email: EMAIL, password: PASSWORD })).status).toBe(200);
  });

  it("sends only the first 5 characters of the SHA-1 hash", async () => {
    hibpReplies("ok");
    await resetTo(BREACHED);
    const urls = hibp.mock.calls.map(([input]) => String(input)).filter((u) => u.startsWith(HIBP));
    expect(urls).toEqual([HIBP + sha1(BREACHED).slice(0, 5)]);
  });

  it("accepts a password that is not in the corpus", async () => {
    hibpReplies("ok");
    expect((await resetTo(CLEAN)).status).toBe(200);
    expect((await post("/sign-in/email", { email: EMAIL, password: CLEAN })).status).toBe(200);
  });

  it("still enforces the 12-character minimum", async () => {
    hibpReplies("ok");
    const res = await resetTo("short");
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { code: "password_too_short" } });
  });

  it.each(["down", "unreachable", "hangs"] as const)(
    "fails open and logs a warning when HIBP is %s",
    async (reply) => {
      hibpReplies(reply);
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      expect((await resetTo(BREACHED)).status).toBe(200);
      expect(warn).toHaveBeenCalledWith(
        expect.stringMatching(/breach check skipped/),
        expect.anything(),
      );
      expect((await post("/sign-in/email", { email: EMAIL, password: BREACHED })).status).toBe(200);
    },
  );

  it("rejects a breached password on change-password", async () => {
    hibpReplies("ok");
    const cookie = await signInCookie();
    const res = await post(
      "/change-password",
      { currentPassword: PASSWORD, newPassword: BREACHED },
      cookie,
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { code: "password_compromised" } });
    const ok = await post(
      "/change-password",
      { currentPassword: PASSWORD, newPassword: CLEAN },
      cookie,
    );
    expect(ok.status).toBe(200);
  });

  it("does not check passwords on sign-in", async () => {
    hibpReplies("ok");
    expect((await post("/sign-in/email", { email: EMAIL, password: PASSWORD })).status).toBe(200);
    expect(hibp.mock.calls.some(([input]) => String(input).startsWith(HIBP))).toBe(false);
  });
});

describe("checkThenHash", () => {
  const compromised = async () => {
    const { APIError } = await import("better-auth/api");
    throw APIError.from("BAD_REQUEST", { message: "breached", code: "PASSWORD_COMPROMISED" });
  };

  afterEach(() => vi.restoreAllMocks());

  it("propagates errors from the hash function without logging them as HIBP failures", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const hash = checkThenHash(
      async () => "",
      async () => {
        throw new Error("hash failed");
      },
      200,
    );
    await expect(hash(CLEAN)).rejects.toThrow("hash failed");
    expect(warn).not.toHaveBeenCalled();
  });

  it("does not hash a compromised password", async () => {
    const inner = vi.fn(async () => "hashed");
    await expect(checkThenHash(compromised, inner, 200)(BREACHED)).rejects.toMatchObject({
      body: { code: "PASSWORD_COMPROMISED" },
    });
    expect(inner).not.toHaveBeenCalled();
  });

  it("hashes after the timeout when the check never answers", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const hash = checkThenHash(
      () => new Promise<string>(() => {}),
      async () => "hashed",
      50,
    );
    await expect(hash(CLEAN)).resolves.toBe("hashed");
    expect(warn).toHaveBeenCalledWith(
      expect.stringMatching(/breach check skipped/),
      expect.objectContaining({ message: "no answer in 50 ms" }),
    );
  });
});
