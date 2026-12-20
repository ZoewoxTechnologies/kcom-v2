import { Hono } from "hono";
import { asc, isNotNull } from "drizzle-orm";
import { capsules, redirects, type CapsuleDb } from "@kcom/db";
import { publicCache } from "../content/index.js";

/**
 * The whole redirect map in one response. The web server caches it, so it is read rarely;
 * it holds only old and new paths, nothing private. Soft-deleted capsules add a temporary (302)
 * redirect from their own address to the capsule list, until they are restored.
 */
export function redirectRoutes(db: CapsuleDb) {
  return new Hono().use(publicCache).get("/", async (c) => {
    const [rows, deleted] = await Promise.all([
      db
        .select({ from: redirects.fromPath, to: redirects.toPath, status: redirects.status })
        .from(redirects)
        .orderBy(asc(redirects.fromPath)),
      db.select({ slug: capsules.slug }).from(capsules).where(isNotNull(capsules.deletedAt)),
    ]);
    const taken = new Set(rows.map((r) => r.from));
    const own = deleted
      .map((d) => ({ from: `/capsules/${d.slug}`, to: "/capsules", status: 302 }))
      .filter((r) => !taken.has(r.from))
      .sort((a, b) => a.from.localeCompare(b.from));
    return c.json([...rows, ...own]);
  });
}
