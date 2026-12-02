import { describe, expect, it, vi } from "vitest";
import {
  bankRows,
  submitPartnership,
  TYPE_REQUIRED,
  typesFromQuery,
  validatePartnership,
  ways,
} from "./partnership";

describe("partnership rows", () => {
  it("lists the filled bank fields in order", () => {
    expect(
      bankRows({ bankName: "B", accountName: " N ", accountNumber: "1", sortOrSwift: null }),
    ).toEqual([
      { label: "Bank", value: "B" },
      { label: "Account name", value: "N" },
      { label: "Account number", value: "1" },
    ]);
  });
  it("is empty, hiding the block, when settings are blank or unknown", () => {
    expect(
      bankRows({ bankName: " ", accountName: null, accountNumber: null, sortOrSwift: null }),
    ).toEqual([]);
    expect(bankRows(null)).toEqual([]);
  });
});

describe("validatePartnership", () => {
  const ok = { name: "Grace", email: "grace@example.org", partnerTypes: ["Prayer Partners"] };
  it("accepts a name, an email and one partner type", () => {
    expect(validatePartnership(ok)).toEqual({});
  });
  it("requires at least one known partner type", () => {
    expect(validatePartnership({ ...ok, partnerTypes: [] }).partnerTypes).toBe(TYPE_REQUIRED);
    expect(validatePartnership({ ...ok, partnerTypes: ["Other"] }).partnerTypes).toBe(
      TYPE_REQUIRED,
    );
  });
  it("requires a name and a full email", () => {
    expect(validatePartnership({ ...ok, name: " ", email: "a@b" })).toMatchObject({
      name: expect.any(String),
      email: expect.any(String),
    });
  });
});

describe("submitPartnership", () => {
  const input = { name: " Grace ", email: "grace@example.org", partnerTypes: ["Project Partners"] };
  it("posts to /partnership and maps field errors from a 400", async () => {
    const fetcher = vi.fn(async () =>
      Response.json(
        { error: { code: "invalid", details: [{ path: "partnerTypes", message: "Pick one." }] } },
        { status: 400 },
      ),
    ) as unknown as typeof fetch;
    const res = await submitPartnership("http://api.test/", input, { botToken: "t" }, fetcher);
    expect(res).toEqual({
      ok: false,
      fieldErrors: { partnerTypes: "Pick one." },
      message: expect.any(String),
    });
    const [url, init] = (fetcher as unknown as ReturnType<typeof vi.fn>).mock.calls[0]!;
    expect(url).toBe("http://api.test/partnership");
    expect(JSON.parse(init.body)).toEqual({
      name: "Grace",
      email: "grace@example.org",
      partnerTypes: ["Project Partners"],
      botToken: "t",
    });
  });
  it("is ok on 201", async () => {
    const fetcher = (async () => new Response("{}", { status: 201 })) as typeof fetch;
    expect(await submitPartnership("http://api.test", input, {}, fetcher)).toEqual({ ok: true });
  });
});

describe("card links and the type query", () => {
  it("each card links to ?type=<key>#join", () => {
    expect(ways.map((w) => w.key)).toEqual(["prayer", "prosperity", "project"]);
  });
  it("maps type values to partner types, in card order, ignoring unknown ones", () => {
    expect(typesFromQuery(["prosperity"])).toEqual(["Prosperity Partners"]);
    expect(typesFromQuery(["project", "prayer", "bogus"])).toEqual([
      "Prayer Partners",
      "Project Partners",
    ]);
  });
  it("checks nothing without a type", () => {
    expect(typesFromQuery([])).toEqual([]);
    expect(typesFromQuery(["Prayer Partners"])).toEqual([]);
  });
});
