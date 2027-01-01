import { Hono } from "hono";
import { and, count, desc, eq, gte, ilike, lt, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { donationKinds, donations, donationStatuses, type CapsuleDb } from "@kcom/db";
import { lagosDayRange, lagosMonth, lagosMonthRange } from "@kcom/content";
import { idParam, pagination } from "../content/schemas.js";
import { abandonStaleDonations } from "../donation-sweep.js";
import { HttpError } from "../errors.js";
import { likePattern } from "../like.js";
import { requireCan, type AuthEnv } from "../require-permission.js";
import { validate } from "../validate.js";

const day = z.iso.date();
const listQuery = z.object({
  ...pagination(25),
  q: z.string().trim().max(100).optional(),
  status: z.enum(donationStatuses).optional(),
  kind: z.enum(donationKinds).optional(),
  from: day.optional(),
  to: day.optional(),
});

/** Matches name, email or reference, treating % and _ in the search text literally. */
const search = (q: string): SQL => {
  const like = likePattern(q);
  return or(
    ilike(donations.donorName, like),
    ilike(donations.donorEmail, like),
    ilike(donations.reference, like),
  )!;
};

/** Money received and number of paid gifts among the selected rows. */
const paidTotals = {
  paidKobo: sql<number>`coalesce(sum(${donations.amountKobo}) filter (where ${donations.status} = 'paid'), 0)::float8`,
  paidCount: sql<number>`count(*) filter (where ${donations.status} = 'paid')::int`,
};

/**
 * Admin donation list, month summary and detail, behind the /admin guard. Admins see the real
 * name and email of anonymous gifts too (`anonymous` only hides the donor from public display).
 */
export function adminDonationRoutes(db: CapsuleDb) {
  return (
    new Hono<AuthEnv>()
      // Donor details are personal data, so this is admin only.
      .use(requireCan("users:manage"))
      .get("/", validate("query", listQuery), async (c) => {
        const { limit, offset, q, status, kind, from, to } = c.req.valid("query");
        await abandonStaleDonations(db);
        const where = and(
          q ? search(q) : undefined,
          status && eq(donations.status, status),
          kind && eq(donations.kind, kind),
          from ? gte(donations.createdAt, lagosDayRange(from)[0]) : undefined,
          to ? lt(donations.createdAt, lagosDayRange(to)[1]) : undefined,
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
            .select({ n: count(), ...paidTotals })
            .from(donations)
            .where(where),
        ]);
        // `paidKobo` and `paidCount` cover every row matching the filters, not just the page.
        return c.json({
          items,
          total: totals!.n,
          paidKobo: Number(totals!.paidKobo),
          paidCount: totals!.paidCount,
        });
      })
      // Gifts paid in the current Lagos month, whenever they were started.
      .get("/summary", async (c) => {
        const [from, to] = lagosMonthRange(lagosMonth(new Date()));
        const [totals] = await db
          .select(paidTotals)
          .from(donations)
          .where(
            and(
              eq(donations.status, "paid"),
              gte(donations.paidAt, from),
              lt(donations.paidAt, to),
            ),
          );
        return c.json({ paidKobo: Number(totals!.paidKobo), paidCount: totals!.paidCount });
      })
      .get("/:id", validate("param", idParam), async (c) => {
        await abandonStaleDonations(db);
        const [row] = await db
          .select()
          .from(donations)
          .where(eq(donations.id, c.req.valid("param").id));
        if (!row) throw new HttpError(404, "not_found", "donation not found");
        return c.json(row);
      })
  );
}
