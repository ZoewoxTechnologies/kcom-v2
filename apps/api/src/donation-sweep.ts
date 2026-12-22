import { and, eq, lt, sql } from "drizzle-orm";
import { donations, type CapsuleDb } from "@kcom/db";

/** A gift still pending after this long is treated as abandoned. */
export const STALE_PENDING_MS = 24 * 60 * 60 * 1000;

/**
 * Marks pending gifts older than 24 hours as abandoned: the donor never finished paying, or
 * starting the gift failed part way. Cheap enough to run on every webhook and status read.
 */
export async function abandonStaleDonations(db: CapsuleDb, now = new Date()): Promise<void> {
  const cutoff = new Date(now.getTime() - STALE_PENDING_MS);
  await db
    .update(donations)
    .set({ status: "abandoned", updatedAt: sql`now()` })
    .where(and(eq(donations.status, "pending"), lt(donations.createdAt, cutoff)));
}
