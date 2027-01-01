/** What the public pages need from a capsule; picked from the API's response. */
export interface RedirectRule {
  from: string;
  to: string;
  status: number;
}

export interface CapsuleSummary {
  slug: string;
  title: string;
  /** Calendar day in Africa/Lagos, YYYY-MM-DD. */
  displayDate: string;
  scriptureRef: string | null;
  scriptureText: string | null;
}

/** A capsule as listed in the archive. */
export interface CapsuleListItem {
  slug: string;
  title: string;
  /** Calendar day in Africa/Lagos, YYYY-MM-DD. */
  displayDate: string;
  scriptureRef: string | null;
  partNumber: number | null;
  seriesTitle: string | null;
}

/** A series that has live capsules, with figures derived from those capsules. */
export interface SeriesSummary {
  slug: string;
  title: string;
  description: string | null;
  /** Number of live capsules. */
  count: number;
  /** Lagos days (YYYY-MM-DD) of the first and latest capsule. */
  firstDate: string;
  lastDate: string;
  /** Latest part published today or yesterday (Lagos), so the series is still running. */
  inProgress: boolean;
  /** Highest part number so far (or the capsule count when parts are unnumbered). */
  latestPart: number;
}

export interface SeriesDetail {
  series: SeriesSummary;
  /** Oldest first (Day 1 first). */
  capsules: CapsuleListItem[];
}

/** A rich-text document (JSON tree); rendered by `richTextToHtml`. */
export type RichTextDoc = Record<string, unknown>;

/** A published capsule in full. */
export interface Capsule {
  slug: string;
  title: string;
  /** Calendar day in Africa/Lagos, YYYY-MM-DD. */
  displayDate: string;
  scriptureRef: string | null;
  scriptureText: RichTextDoc | null;
  /** Passages to read and meditate on. */
  bibleMeditation: string | null;
  body: RichTextDoc;
  decrees: string[];
  prayer: RichTextDoc | null;
  authorSource: string | null;
  series: { slug: string; title: string } | null;
  partNumber: number | null;
  /** Optional banner photo; the section is hidden when absent. */
  bannerUrl: string | null;
}

/** Enough of a capsule to link to it. */
export type CapsuleLink = Pick<CapsuleListItem, "slug" | "title" | "displayDate" | "scriptureRef">;

export interface CapsuleNeighbours {
  prev: CapsuleLink | null;
  next: CapsuleLink | null;
}

/** A published blog post, without its body: enough for cards and lists. */
export interface BlogPostSummary {
  slug: string;
  title: string;
  /** Calendar day, YYYY-MM-DD. */
  date: string;
  excerpt: string | null;
  heroImageUrl: string | null;
  tags: string[];
}

/** A published blog post in full. */
export interface BlogPost extends BlogPostSummary {
  body: RichTextDoc;
}

/** A published event in full. Optional parts are null when not set. */
export interface EventDetail {
  slug: string;
  title: string;
  startsAt: string;
  endsAt: string | null;
  allDay: boolean;
  place: string | null;
  description: RichTextDoc | null;
  imageUrl: string | null;
  /** Join link when the event is also online. */
  onlineUrl: string | null;
  /** One "time · item" line per entry. */
  programme: string | null;
  /** The write-up, once it is published. */
  relatedPost: { slug: string; title: string } | null;
}

/** An event as listed on the Events page. */
export interface EventSummary {
  slug: string;
  title: string;
  startsAt: string;
  endsAt: string | null;
  allDay: boolean;
  place: string | null;
  /** Plain-text description. */
  summary: string | null;
  /** Also streamed online. */
  online: boolean;
  /** Poster, when one was uploaded. */
  imageUrl: string | null;
}

export interface BlogListQuery {
  limit?: number;
  offset?: number;
}

/** A published book, as listed on the Books page. */
export interface Book {
  slug: string;
  title: string;
  /** Plain-text blurb. */
  description: string | null;
  /** The full description with its emphasis; shown whole on the book's own page. */
  descriptionDoc: RichTextDoc | null;
  coverUrl: string | null;
  purchaseUrl: string | null;
  /** A downloadable PDF, when one was uploaded. */
  pdfUrl: string | null;
  publishedYear: number | null;
  /** Not in the API yet: null there, so the kind label and filter stay hidden. */
  kind: BookKind | null;
  author: string | null;
  sampleUrl: string | null;
}

export const bookKinds = ["Book", "Mini-book", "New Year message"] as const;
export type BookKind = (typeof bookKinds)[number];

/** A page edited in the admin (privacy policy and similar): its title and one rich-text body. */
export interface StaticPage {
  slug: string;
  title: string;
  body: RichTextDoc;
}

export interface ContactDetails {
  email: string | null;
  phone: string | null;
  address: string | null;
  registrationNumber: string | null;
  /** Social profiles the admin has filled in, in display order. */
  social: { label: string; href: string }[];
}

/** Bank transfer details from site settings. Fields the admin left blank are null. */
export interface BankDetails {
  bankName: string | null;
  accountName: string | null;
  accountNumber: string | null;
  sortOrSwift: string | null;
}

/** A ministry team member from site settings, in the order the admin set. */
export interface TeamMember {
  name: string;
  /** Null when the member has no title. */
  role: string | null;
  bio: RichTextDoc | null;
  /** Cloudinary image URL. */
  portraitUrl: string | null;
}

/** A ministry arm from site settings, in the order the admin set. */
export interface MinistryArm {
  name: string;
  description: RichTextDoc | null;
  /** Cloudinary image URL, e.g. the arm's logo. */
  imageUrl: string | null;
}

export interface DataSource {
  latestCapsule(): Promise<CapsuleSummary | null>;
  /** Lagos day (YYYY-MM-DD) of the oldest published capsule; null when there are none. */
  earliestCapsuleDate(): Promise<string | null>;
  capsuleBySlug(slug: string): Promise<Capsule | null>;
  /** The capsule published on a Lagos day (YYYY-MM-DD). */
  capsuleByDate(date: string): Promise<Capsule | null>;
  /** The nearest published capsules before and after the one with this slug. */
  capsuleNeighbours(slug: string): Promise<CapsuleNeighbours | null>;
  /** Live capsules published in a Lagos month (YYYY-MM), newest first. */
  listCapsulesInMonth(month: string): Promise<CapsuleListItem[]>;
  /** Every live capsule, newest first (for the sitemap and feeds). */
  listAllCapsules(): Promise<CapsuleListItem[]>;
  /** Every series with live capsules. */
  listSeries(): Promise<SeriesSummary[]>;
  seriesBySlug(slug: string): Promise<SeriesDetail | null>;
  /** Published posts, newest first. */
  listBlogPosts(query?: BlogListQuery): Promise<BlogPostSummary[]>;
  blogPostBySlug(slug: string): Promise<BlogPost | null>;
  /** Published books, in the order set in the admin. */
  listBooks(): Promise<Book[]>;
  bookBySlug(slug: string): Promise<Book | null>;
  eventBySlug(slug: string): Promise<EventDetail | null>;
  /** Published events: upcoming soonest first, past newest first. */
  listEvents(when: "upcoming" | "past", limit?: number): Promise<EventSummary[]>;
  /** Visible homepage sections as the API names them, in display order. Empty when unknown. */
  listHomepageSections(): Promise<string[]>;
  /** Public contact details from site settings; null when unknown. Fields the admin left blank are null. */
  contactDetails(): Promise<ContactDetails | null>;
  /** Public bank details from site settings; null when unknown. Never sample values. */
  bankDetails(): Promise<BankDetails | null>;
  /** A published page from the pages API; null when it does not exist. */
  pageBySlug(slug: string): Promise<StaticPage | null>;
  /** Old-site paths and where they now live. Empty when unknown. */
  listRedirects(): Promise<RedirectRule[]>;
  /** The ministry team from site settings. Empty when unknown. */
  listTeam(): Promise<TeamMember[]>;
  /** The ministry arms from site settings. Empty when unknown. */
  listArms(): Promise<MinistryArm[]>;
}

/**
 * Every DataSource method name; wrappers are built from this. Listing a name that does not exist
 * or leaving one out is a compile error, so adding a method is a one-line change here.
 */
export const dataMethods = [
  "latestCapsule",
  "earliestCapsuleDate",
  "capsuleBySlug",
  "capsuleByDate",
  "capsuleNeighbours",
  "listCapsulesInMonth",
  "listAllCapsules",
  "listSeries",
  "seriesBySlug",
  "listBlogPosts",
  "blogPostBySlug",
  "listBooks",
  "bookBySlug",
  "eventBySlug",
  "listEvents",
  "listHomepageSections",
  "contactDetails",
  "bankDetails",
  "pageBySlug",
  "listRedirects",
  "listTeam",
  "listArms",
] as const satisfies readonly (keyof DataSource)[];

type MissingMethods = Exclude<keyof DataSource, (typeof dataMethods)[number]>;
/** Fails to compile (type `never` is not `true`) when a DataSource method is missing from `dataMethods`. */
export const dataMethodsComplete: [MissingMethods] extends [never] ? true : never = true;
