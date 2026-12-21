import { sql } from "drizzle-orm";
import { contactTopics } from "./contact-topics.js";
import { userRoles, type UserRole } from "@kcom/permissions";
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/** Rich text is stored as a JSON document (editor-agnostic). */
export type RichText = Record<string, unknown>;

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

export const publishStatus = pgEnum("publish_status", ["draft", "scheduled", "published"]);
export const subscriberStatus = pgEnum("subscriber_status", [
  "pending",
  "confirmed",
  "unsubscribed",
]);

export const people = pgTable("people", {
  id: id(),
  name: text("name").notNull(),
  role: text("role"),
  bio: text("bio"),
  photoUrl: text("photo_url"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const series = pgTable("series", {
  id: id(),
  title: text("title").notNull(),
  slug: text("slug").notNull().unique(),
  description: text("description"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const capsules = pgTable(
  "capsules",
  {
    id: id(),
    title: text("title").notNull(),
    slug: text("slug").notNull().unique(),
    scriptureRef: text("scripture_ref"),
    scriptureText: jsonb("scripture_text").$type<RichText>(),
    body: jsonb("body").$type<RichText>().notNull(),
    decrees: text("decrees")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    prayer: jsonb("prayer").$type<RichText>(),
    /** Passages to read and meditate on today (free text, e.g. "Romans 12:1-8; Philippians 4:4-9"). */
    bibleMeditation: text("bible_meditation"),
    /** Display credit, e.g. "Adetokunbo O. Ilesanmi (Meditations)". Changed when a capsule is by someone else. */
    authorSource: text("author_source"),
    seriesId: uuid("series_id").references(() => series.id, { onDelete: "set null" }),
    partNumber: integer("part_number"),
    status: publishStatus("status").notNull().default("draft"),
    /** Go-live instant. The app defaults it to the next midnight Africa/Lagos. */
    publishAt: timestamp("publish_at", { withTimezone: true }).notNull(),
    legacyNid: integer("legacy_nid").unique(),
    legacyPath: text("legacy_path"),
    /** Set when an admin deletes the capsule; null while it exists. Restoring clears it. */
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("capsules_legacy_path_idx").on(t.legacyPath),
    // One published or scheduled capsule per Africa/Lagos calendar day; deleted ones don't count.
    uniqueIndex("capsules_one_per_lagos_day_idx")
      .on(sql`((${t.publishAt} AT TIME ZONE 'Africa/Lagos')::date)`)
      .where(sql`${t.status} <> 'draft' AND ${t.deletedAt} IS NULL`),
    index("capsules_status_publish_at_idx").on(t.status, t.publishAt),
    check("capsules_slug_format", sql`${t.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
    check("capsules_title_not_blank", sql`btrim(${t.title}) <> ''`),
    index("capsules_series_idx").on(t.seriesId, t.partNumber),
    check("capsules_part_needs_series", sql`${t.partNumber} IS NULL OR ${t.seriesId} IS NOT NULL`),
  ],
);

export const blogPosts = pgTable(
  "blog_posts",
  {
    id: id(),
    title: text("title").notNull(),
    slug: text("slug").notNull().unique(),
    date: date("date", { mode: "string" }).notNull(),
    excerpt: text("excerpt"),
    body: jsonb("body").$type<RichText>().notNull(),
    heroImageUrl: text("hero_image_url"),
    tags: text("tags")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    authorId: uuid("author_id").references(() => people.id, { onDelete: "set null" }),
    status: publishStatus("status").notNull().default("draft"),
    publishAt: timestamp("publish_at", { withTimezone: true }),
    legacyNid: integer("legacy_nid").unique(),
    legacyPath: text("legacy_path"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("blog_posts_status_date_idx").on(t.status, t.date),
    uniqueIndex("blog_posts_legacy_path_idx").on(t.legacyPath),
  ],
);

export const pages = pgTable(
  "pages",
  {
    id: id(),
    title: text("title").notNull(),
    slug: text("slug").notNull().unique(),
    seoTitle: text("seo_title"),
    seoDescription: text("seo_description"),
    status: publishStatus("status").notNull().default("draft"),
    publishAt: timestamp("publish_at", { withTimezone: true }),
    legacyPath: text("legacy_path"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("pages_legacy_path_idx").on(t.legacyPath)],
);

/** Permanent redirects from legacy site paths to their new paths. Loaded by the migration import. */
export const redirects = pgTable(
  "redirects",
  {
    id: id(),
    /** Old path including the leading slash, e.g. "/content/new-beginning-word". */
    fromPath: text("from_path").notNull(),
    toPath: text("to_path").notNull(),
    status: integer("status").notNull().default(301),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("redirects_from_path_idx").on(t.fromPath),
    check("redirects_from_path_format", sql`${t.fromPath} LIKE '/%'`),
    check(
      "redirects_to_path_format",
      sql`${t.toPath} LIKE '/%' AND left(${t.toPath}, 2) NOT IN ('//', '/\\')`,
    ),
    check("redirects_status", sql`${t.status} IN (301, 302, 307, 308)`),
  ],
);

export const pageSections = pgTable(
  "page_sections",
  {
    id: id(),
    pageId: uuid("page_id")
      .notNull()
      .references(() => pages.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    /** Section kind, e.g. "hero", "richText", "cta". Props shape depends on it. */
    type: text("type").notNull(),
    props: jsonb("props").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("page_sections_page_position_idx").on(t.pageId, t.position)],
);

/** Fixed set of homepage blocks; editors reorder or hide them but never add or remove. */
export const homepageSectionKeys = [
  "todays_capsule",
  "current_series",
  "past_series",
  "blog",
  "events_books",
  "email_signup",
] as const;
export type HomepageSectionKey = (typeof homepageSectionKeys)[number];

export const homepageSections = pgTable(
  "homepage_sections",
  {
    key: text("key").$type<HomepageSectionKey>().primaryKey(),
    position: integer("position").notNull(),
    visible: boolean("visible").notNull().default(true),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("homepage_sections_position_idx").on(t.position),
    check(
      "homepage_sections_key_valid",
      sql`${t.key} IN (${sql.join(
        homepageSectionKeys.map((k) => sql.raw(`'${k}'`)),
        sql.raw(","),
      )})`,
    ),
    // Today's Capsule is pinned first and always shown.
    check(
      "homepage_sections_capsule_pinned",
      sql`${t.key} <> 'todays_capsule' OR (${t.position} = 0 AND ${t.visible})`,
    ),
  ],
);

export const books = pgTable("books", {
  id: id(),
  title: text("title").notNull(),
  slug: text("slug").notNull().unique(),
  description: jsonb("description").$type<RichText>(),
  coverUrl: text("cover_url"),
  purchaseUrl: text("purchase_url"),
  /** Optional downloadable PDF of the book, hosted on Cloudinary. */
  pdfUrl: text("pdf_url"),
  publishedYear: integer("published_year"),
  /** Drupal node id for books imported from the old site; null for books made in the admin. */
  legacyNid: integer("legacy_nid").unique(),
  /** Display order, lowest first; titles break ties. */
  position: integer("position").notNull().default(0),
  authorId: uuid("author_id").references(() => people.id, { onDelete: "set null" }),
  status: publishStatus("status").notNull().default("draft"),
  publishAt: timestamp("publish_at", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const siteSettings = pgTable(
  "site_settings",
  {
    /** Singleton: always 1. */
    id: integer("id").primaryKey().default(1),
    siteName: text("site_name").notNull(),
    tagline: text("tagline"),
    contactEmail: text("contact_email"),
    contactPhone: text("contact_phone"),
    copyrightText: text("copyright_text"),
    footerTagline: text("footer_tagline"),
    postalAddress: text("postal_address"),
    facebookUrl: text("facebook_url"),
    youtubeUrl: text("youtube_url"),
    instagramUrl: text("instagram_url"),
    xUrl: text("x_url"),
    whatsappChannelUrl: text("whatsapp_channel_url"),
    telegramUrl: text("telegram_url"),
    bankName: text("bank_name"),
    bankAccountName: text("bank_account_name"),
    bankAccountNumber: text("bank_account_number"),
    bankSortOrSwift: text("bank_sort_or_swift"),
    givingNote: text("giving_note"),
    updatedAt: updatedAt(),
  },
  (t) => {
    // Backslashes are doubled below: in a template literal a bare `\s` becomes a plain "s".
    const url = (c: typeof t.facebookUrl) => sql`${c} IS NULL OR ${c} ~ '^https?://[^\\s]+$'`;
    return [
      check("site_settings_singleton", sql`${t.id} = 1`),
      check(
        "site_settings_email_format",
        sql`${t.contactEmail} IS NULL OR ${t.contactEmail} ~ '^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$'`,
      ),
      check("site_settings_facebook_url", url(t.facebookUrl)),
      check("site_settings_youtube_url", url(t.youtubeUrl)),
      check("site_settings_instagram_url", url(t.instagramUrl)),
      check("site_settings_x_url", url(t.xUrl)),
      check("site_settings_whatsapp_url", url(t.whatsappChannelUrl)),
      check("site_settings_telegram_url", url(t.telegramUrl)),
    ];
  },
);

export const subscribers = pgTable(
  "subscribers",
  {
    id: id(),
    email: text("email").notNull(),
    name: text("name"),
    status: subscriberStatus("status").notNull().default("pending"),
    confirmToken: text("confirm_token").unique(),
    source: text("source"),
    subscribedAt: timestamp("subscribed_at", { withTimezone: true }).notNull().defaultNow(),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    unsubscribedAt: timestamp("unsubscribed_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("subscribers_email_idx").on(sql`lower(${t.email})`)],
);

// Auth tables (Better Auth). Ids are text because Better Auth generates them.

export { userRoles };
export type { UserRole };

export const users = pgTable(
  "users",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    role: text("role").$type<UserRole>().notNull().default("editor"),
    /** Set when an admin deactivates the user; they cannot sign in until cleared. */
    deactivatedAt: timestamp("deactivated_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [check("users_role_valid", sql`${t.role} IN ('admin', 'editor')`)],
);

export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const accounts = pgTable(
  "accounts",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    /** Password hash for the credential provider. */
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("accounts_user_idx").on(t.userId)],
);

export const verifications = pgTable("verifications", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Shared across API instances so failed-sign-in limits survive restarts and scale-out. */
export const rateLimits = pgTable("rate_limits", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

export const events = pgTable(
  "events",
  {
    id: id(),
    title: text("title").notNull(),
    slug: text("slug").notNull().unique(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    place: text("place"),
    description: jsonb("description").$type<RichText>(),
    imageUrl: text("image_url"),
    allDay: boolean("all_day").notNull().default(false),
    /** Where to join online; set means the event is also online. */
    onlineUrl: text("online_url"),
    /** One "time · item" line per entry. */
    programme: text("programme"),
    relatedPostId: uuid("related_post_id").references(() => blogPosts.id, { onDelete: "set null" }),
    status: publishStatus("status").notNull().default("draft"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("events_status_starts_at_idx").on(t.status, t.startsAt),
    check("events_ends_after_start", sql`${t.endsAt} IS NULL OR ${t.endsAt} >= ${t.startsAt}`),
  ],
);

export const contactTopic = pgEnum("contact_topic", contactTopics);
export const contactMessageStatus = pgEnum("contact_message_status", ["new", "read"]);

export const contactMessages = pgTable(
  "contact_messages",
  {
    id: id(),
    topic: contactTopic("topic").notNull(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    message: text("message").notNull(),
    /** Prayer requests the sender wants kept to the prayer team. */
    keepPrivate: boolean("keep_private").notNull().default(false),
    status: contactMessageStatus("status").notNull().default("new"),
    createdAt: createdAt(),
  },
  (t) => [index("contact_messages_status_created_at_idx").on(t.status, t.createdAt)],
);

export const teamMembers = pgTable("team_members", {
  id: id(),
  name: text("name").notNull(),
  /** Null when the member has no title. */
  role: text("role"),
  bio: jsonb("bio").$type<RichText>(),
  /** Cloudinary image URL. */
  portraitUrl: text("portrait_url"),
  position: integer("position").notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const ministryArms = pgTable("ministry_arms", {
  id: id(),
  name: text("name").notNull(),
  description: jsonb("description").$type<RichText>(),
  /** Cloudinary image URL. */
  imageUrl: text("image_url"),
  position: integer("position").notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const activityActions = [
  "create",
  "update",
  "publish",
  "unpublish",
  "delete",
  "restore",
] as const;
export type ActivityAction = (typeof activityActions)[number];

/**
 * One row per change a person made in the admin. Ids and labels only: no content snapshots.
 * The user's name is kept as a label so the row (and its monthly archive) still reads after the
 * account changes. `entity_id` is text because it can point at a row that has since been deleted.
 */
export const activityLog = pgTable(
  "activity_log",
  {
    id: id(),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    userName: text("user_name").notNull(),
    action: text("action").$type<ActivityAction>().notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    title: text("title").notNull(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("activity_log_at_idx").on(t.at),
    // Finds the same person's latest row for an item, to merge repeat edits.
    index("activity_log_item_idx").on(t.userId, t.entityType, t.entityId, t.at),
    check(
      "activity_log_action_valid",
      sql`${t.action} IN ('create', 'update', 'publish', 'unpublish', 'delete', 'restore')`,
    ),
  ],
);

export const donationStatuses = [
  "pending",
  "paid",
  "failed",
  "abandoned",
  "refunded",
  "disputed",
] as const;
export type DonationStatus = (typeof donationStatuses)[number];

export const donationKinds = ["one_off", "recurring_first", "recurring_renewal"] as const;
export type DonationKind = (typeof donationKinds)[number];

/**
 * One row per Paystack charge. Amounts are in kobo (naira only). Donor name and email are always
 * stored; `anonymous` only hides the donor from public display. Rows are kept indefinitely.
 */
export const donations = pgTable(
  "donations",
  {
    id: id(),
    /** Our transaction reference, sent to Paystack. */
    reference: text("reference").notNull().unique(),
    status: text("status").$type<DonationStatus>().notNull().default("pending"),
    amountKobo: bigint("amount_kobo", { mode: "number" }).notNull(),
    currency: text("currency").notNull().default("NGN"),
    /** Paystack's fee, known once the charge succeeds. */
    feeKobo: bigint("fee_kobo", { mode: "number" }),
    /** Payment channel reported by Paystack, e.g. card or bank_transfer. */
    channel: text("channel"),
    donorName: text("donor_name").notNull(),
    donorEmail: text("donor_email").notNull(),
    anonymous: boolean("anonymous").notNull().default(false),
    fund: text("fund").notNull().default("partnership"),
    note: text("note"),
    kind: text("kind").$type<DonationKind>().notNull().default("one_off"),
    planCode: text("plan_code"),
    subscriptionCode: text("subscription_code"),
    customerCode: text("customer_code"),
    paystackTransactionId: text("paystack_transaction_id"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    receiptSentAt: timestamp("receipt_sent_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("donations_status_created_at_idx").on(t.status, t.createdAt),
    index("donations_donor_email_idx").on(t.donorEmail),
    index("donations_subscription_code_idx").on(t.subscriptionCode),
    check(
      "donations_status_valid",
      sql`${t.status} IN ('pending', 'paid', 'failed', 'abandoned', 'refunded', 'disputed')`,
    ),
    check(
      "donations_kind_valid",
      sql`${t.kind} IN ('one_off', 'recurring_first', 'recurring_renewal')`,
    ),
    check("donations_amount_positive", sql`${t.amountKobo} > 0`),
  ],
);

/** Every Paystack webhook delivery, kept to dedupe retries and to replay failures. */
export const paystackEvents = pgTable(
  "paystack_events",
  {
    id: id(),
    /** Identifies one delivery (event type plus Paystack's id), so a retry is ignored. */
    dedupeKey: text("dedupe_key").notNull().unique(),
    type: text("type").notNull(),
    reference: text("reference"),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    /** Set when processing failed. */
    error: text("error"),
  },
  (t) => [index("paystack_events_reference_idx").on(t.reference)],
);
