import { beforeEach, describe, expect, it, vi } from "vitest";
import { contactMessages } from "@kcom/db";
import { createTestDb } from "@kcom/db/test-db";
import { createApp, type AppOptions } from "./app.js";
import { turnstileBotCheck } from "./turnstile.js";
import { noopMailer } from "./mailer.js";

const ok = { name: "Grace", email: "grace@example.org", partnerTypes: ["Prayer Partners"] };

let db: Awaited<ReturnType<typeof createTestDb>>;
let app: ReturnType<typeof createApp>;
beforeEach(async () => {
  db = await createTestDb();
  app = createApp(db, { corsOrigins: ["http://web.test"] });
});

const post = (body: unknown, target = app) =>
  target.request("/partnership", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: "http://web.test",
      "x-forwarded-for": "203.0.113.5",
    },
    body: JSON.stringify(body),
  });
type ErrorBody = { error: { code: string; details?: { path: string; message: string }[] } };

describe("POST /partnership", () => {
  it("saves the request as a partnership contact message, types in display order", async () => {
    const res = await post({ ...ok, partnerTypes: ["Project Partners", "Prayer Partners"] });
    expect(res.status).toBe(201);
    expect(res.headers.get("access-control-allow-origin")).toBe("http://web.test");
    const rows = await db.select().from(contactMessages);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      topic: "partnership",
      name: "Grace",
      email: "grace@example.org",
      message: "Would like to be: Prayer Partners, Project Partners",
      status: "new",
    });
  });

  it("requires at least one partner type", async () => {
    for (const partnerTypes of [[], undefined]) {
      const res = await post({ ...ok, partnerTypes });
      expect(res.status).toBe(400);
      const body = (await res.json()) as ErrorBody;
      expect(body.error.details?.some((d) => d.path === "partnerTypes")).toBe(true);
    }
    expect(await db.select().from(contactMessages)).toHaveLength(0);
  });

  it("rejects an unknown partner type, a missing name and a bad email", async () => {
    expect((await post({ ...ok, partnerTypes: ["Silent Partners"] })).status).toBe(400);
    const res = await post({ ...ok, name: " ", email: "nope" });
    expect(res.status).toBe(400);
    const paths = ((await res.json()) as ErrorBody).error.details?.map((d) => d.path);
    expect(paths).toEqual(expect.arrayContaining(["name", "email"]));
    expect(await db.select().from(contactMessages)).toHaveLength(0);
  });

  it("silently drops a filled honeypot", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect((await post({ ...ok, hp_url: "http://spam.test" })).status).toBe(201);
    expect(await db.select().from(contactMessages)).toHaveLength(0);
    warn.mockRestore();
  });

  it("fails closed with Turnstile: a missing or rejected token stores nothing", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const verify = vi.fn(async (_url: unknown, init?: RequestInit) => {
      const token = new URLSearchParams(init?.body as URLSearchParams).get("response");
      return Response.json({ success: token === "good" });
    }) as unknown as typeof fetch;
    const checked = createApp(db, {
      corsOrigins: ["http://web.test"],
      contactBotCheck: turnstileBotCheck("secret", verify),
    } satisfies AppOptions);
    const missing = await post(ok, checked);
    expect(missing.status).toBe(400);
    expect(((await missing.json()) as ErrorBody).error.code).toBe("verification_failed");
    expect((await post({ ...ok, botToken: "bad" }, checked)).status).toBe(400);
    expect(await db.select().from(contactMessages)).toHaveLength(0);
    expect((await post({ ...ok, botToken: "good" }, checked)).status).toBe(201);
    expect(await db.select().from(contactMessages)).toHaveLength(1);
    warn.mockRestore();
  });

  it("sends the partnership alert and still succeeds when it fails", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const sendPartnershipAlert = vi.fn().mockRejectedValue(new Error("down"));
    const withMailer = createApp(db, {
      corsOrigins: ["http://web.test"],
      mailer: { ...noopMailer, sendPartnershipAlert },
    });
    expect((await post(ok, withMailer)).status).toBe(201);
    expect(sendPartnershipAlert).toHaveBeenCalledWith({
      name: "Grace",
      email: "grace@example.org",
      partnerTypes: ["Prayer Partners"],
    });
    await new Promise((r) => setTimeout(r, 0));
    error.mockRestore();
  });
});
