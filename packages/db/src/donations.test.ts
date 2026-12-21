import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb } from "./test-db.js";
import { donations, paystackEvents } from "./schema.js";

let db: Awaited<ReturnType<typeof createTestDb>>;
beforeAll(async () => {
  db = await createTestDb();
});

describe("donations schema", () => {
  const base = { donorName: "A Donor", donorEmail: "a@example.org", amountKobo: 500000 };

  it("defaults to a pending one-off naira gift to the partnership fund", async () => {
    const [row] = await db
      .insert(donations)
      .values({ ...base, reference: "ref-1" })
      .returning();
    expect(row).toMatchObject({
      status: "pending",
      kind: "one_off",
      currency: "NGN",
      fund: "partnership",
      anonymous: false,
    });
  });

  it("rejects a duplicate reference, a bad status and a non-positive amount", async () => {
    await expect(db.insert(donations).values({ ...base, reference: "ref-1" })).rejects.toThrow();
    await expect(
      db.insert(donations).values({ ...base, reference: "ref-2", status: "nope" as never }),
    ).rejects.toThrow();
    await expect(
      db.insert(donations).values({ ...base, reference: "ref-3", amountKobo: 0 }),
    ).rejects.toThrow();
  });

  it("dedupes webhook events by key", async () => {
    const event = { dedupeKey: "charge.success:1", type: "charge.success", payload: {} };
    await db.insert(paystackEvents).values(event);
    await expect(db.insert(paystackEvents).values(event)).rejects.toThrow();
  });
});
