ALTER TABLE "books" ADD COLUMN "legacy_nid" integer;--> statement-breakpoint
ALTER TABLE "books" ADD CONSTRAINT "books_legacy_nid_unique" UNIQUE("legacy_nid");