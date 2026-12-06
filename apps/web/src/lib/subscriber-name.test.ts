import { describe, expect, it, vi } from "vitest";
import {
  NAME_EXPIRED,
  NAME_FAILED,
  NAME_RATE_LIMITED,
  NAME_REQUIRED,
  NAME_TOO_LONG,
  submitName,
  validateName,
} from "./subscriber-name";

const reply = (status: number) => vi.fn(async () => new Response(null, { status }));

describe("validateName", () => {
  it("accepts a trimmed full name", () => expect(validateName("  Ada Lovelace ")).toBeNull());
  it("rejects blank, over-long and control characters", () => {
    expect(validateName("   ")).toBe(NAME_REQUIRED);
    expect(validateName("x".repeat(101))).toBe(NAME_TOO_LONG);
    expect(validateName("Ada\nLovelace")).toBe(NAME_REQUIRED);
  });
});

describe("submitName", () => {
  it("posts the token and trimmed name, forwarding the visitor address", async () => {
    const f = reply(204);
    const res = await submitName(
      "http://api.test/",
      { token: "tok", name: " Ada ", clientIp: "2.2.2.2" },
      f,
    );
    expect(res).toEqual({ ok: true, name: "Ada" });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://api.test/subscribers/name");
    expect(JSON.parse(init.body as string)).toEqual({ token: "tok", name: "Ada" });
    expect((init.headers as Record<string, string>)["x-forwarded-for"]).toBe("2.2.2.2");
  });
  it("does not call the API for an invalid name or missing token", async () => {
    const f = reply(204);
    expect(await submitName("http://api.test", { token: "tok", name: " " }, f)).toMatchObject({
      ok: false,
      message: NAME_REQUIRED,
      status: 400,
    });
    expect(await submitName("http://api.test", { token: "", name: "Ada" }, f)).toMatchObject({
      ok: false,
      message: NAME_EXPIRED,
    });
    expect(f).not.toHaveBeenCalled();
  });
  it("maps API failures to messages", async () => {
    expect(
      await submitName("http://api.test", { token: "t", name: "Ada" }, reply(400)),
    ).toMatchObject({ message: NAME_EXPIRED, status: 400 });
    expect(
      await submitName("http://api.test", { token: "t", name: "Ada" }, reply(429)),
    ).toMatchObject({ message: NAME_RATE_LIMITED, status: 429 });
    expect(
      await submitName("http://api.test", { token: "t", name: "Ada" }, reply(500)),
    ).toMatchObject({ message: NAME_FAILED, status: 502 });
    const down = vi.fn().mockRejectedValue(new Error("net"));
    expect(
      await submitName("http://api.test", { token: "t", name: "Ada" }, down as never),
    ).toMatchObject({ message: NAME_FAILED });
  });
});
