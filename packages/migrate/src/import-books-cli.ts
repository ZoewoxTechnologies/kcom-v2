import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { createDb } from "@kcom/db";
import { transformBooks } from "./books.ts";
import { uploadCovers } from "./covers.ts";
import type { RawNode } from "./extract.ts";
import { importBooks } from "./import-books.ts";

const extractDir = resolve(process.env.EXTRACT_DIR ?? "data/legacy/extract");
const filesDirs = [process.env.LEGACY_FILES ?? "data/legacy/files", "data/legacy/private"].map(
  (d) => resolve(d),
);
const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const sinceArg = args.find((a) => a.startsWith("--since="))?.slice("--since=".length);
const since = sinceArg ? new Date(sinceArg) : undefined;
if (since && Number.isNaN(since.getTime())) throw new Error("--since must be a valid date");

const dir = join(extractDir, "kcom_books");
const nodes = readdirSync(dir).map(
  (f) => JSON.parse(readFileSync(join(dir, f), "utf8")) as RawNode,
);
const { books, issues } = transformBooks(nodes);

// A dry run only looks for the cover files; nothing is uploaded.
const {
  CLOUDINARY_CLOUD_NAME: cloudName,
  CLOUDINARY_API_KEY: apiKey,
  CLOUDINARY_API_SECRET: apiSecret,
} = process.env;
const auth =
  !dryRun && cloudName && apiKey && apiSecret ? { cloudName, apiKey, apiSecret } : undefined;
const covers = await uploadCovers(books, filesDirs, auth);

const db = createDb();
try {
  const result = await importBooks(db, { books, coverUrls: covers.urls }, { since, dryRun });
  console.log(
    JSON.stringify(
      {
        mode: dryRun ? "dry-run" : since ? `since ${since.toISOString()}` : "full",
        result,
        expected: books.length,
        countsMatch: result.inDatabase === books.length,
        covers: {
          uploaded: covers.urls.size,
          missing: covers.missing,
          upload: auth ? "on" : dryRun ? "off (dry run)" : "off (no Cloudinary env)",
        },
        issues,
      },
      null,
      2,
    ),
  );
  if (result.inDatabase !== books.length) process.exitCode = 1;
} finally {
  await db.pool.end();
}
