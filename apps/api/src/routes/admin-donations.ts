import { Hono } from "hono";
import { and, count, desc, eq, gte, ilike, lt, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { donationKinds, donations, donationStatuses, type CapsuleDb } from "@kcom/db";
import { idParam, pagination } from "../content/schemas.js";
import { HttpError } from "../errors.js";
import { requireCan, type AuthEnv } from "../require-permission.js";
import { validate } from "../validate.js";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "must be YYYY-MM-DD");
const listQuery = z.object({
  ...pagination(25),
  q: z.string().trim().max(100).optional(),
  status: z.enum(donationStatuses).optional(),
  kind: z.enum(donationKinds).optional(),
  from: day.optional(),
  to: day.optional(),
});

/** Start of a Lagos calendar day (UTC+1, no daylight saving), as an instant. */
const lagosDayStart = (iso: string, plusDays = 0) => {
  const d = new Date(`${iso}T00:00:00+01:00`);
  d.setUTCDate(d.getUTCDate() + plusDays);
  return d;
};

/** Matches name, email or reference, treating % and _ in the search text literally. */
const search = (q: string): SQL => {
  const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  return or(
    ilike(donations.donorName, like),
    ilike(donations.donorEmail, like),
    ilike(donations.reference, like),
  )!;
};

/**
 * Admin donation list and detail, behind the /admin guard. Admins see the real name and email
 * of anonymous gifts too (`anonymous` only hides the donor from public display).
 */
export function adminDonationRoutes(db: CapsuleDb) {
  return (
    new Hono<AuthEnv>()
      // Donor details are personal data, so this is admin only.
      .use(requireCan("users:manage"))
      .get("/", validate("query", listQuery), async (c) => {
        const { limit, offset, q, status, kind, from, to } = c.req.valid("query");
        const where = and(
          q ? search(q) : undefined,
          status && eq(donations.status, status),
          kind && eq(donations.kind, kind),
          from ? gte(donations.createdAt, lagosDayStart(from)) : undefined,
          to ? lt(donations.createdAt, lagosDayStart(to, 1)) : undefined,
        );
        const [items, [totals]] = await Promise.all([
          db
            .select({
              id: donations.id,
              reference: donations.reference,
              status: donations.status,
              kind: donations.kind,
              amountKobo: donations.amountKobo,
              currency: donations.currency,
              donorName: donations.donorName,
              donorEmail: donations.donorEmail,
              anonymous: donations.anonymous,
              createdAt: donations.createdAt,
            })
            .from(donations)
            .where(where)
            .orderBy(desc(donations.createdAt), desc(donations.id))
            .limit(limit)
            .offset(offset),
          db
            .select({
              n: count(),
              paidKobo: sql<number>`coalesce(sum(${donations.amountKobo}) filter (where ${donations.status} = 'paid'), 0)::float8`,
            })
            .from(donations)
            .where(where),
        ]);
        // `paidKobo` is the money received across every row matching the filters, not just the page.
        return c.json({ items, total: totals!.n, paidKobo: Number(totals!.paidKobo) });
      })
      .get("/:id", validate("param", idParam), async (c) => {
        const [row] = await db
          .select()
          .from(donations)
          .where(eq(donations.id, c.req.valid("param").id));
        if (!row) throw new HttpError(404, "not_found", "donation not found");
        return c.json(row);
      })
  );
}
