import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { BookRecord } from "./books.ts";

export interface CloudinaryAuth {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

export const COVER_FOLDER = "kcom/books";

/** Cloudinary's signature: SHA-1 of the sorted `k=v` params joined by `&`, plus the secret. */
const sign = (params: Record<string, string>, secret: string) =>
  createHash("sha1")
    .update(
      Object.keys(params)
        .sort()
        .map((k) => `${k}=${params[k]}`)
        .join("&") + secret,
    )
    .digest("hex");

/** Stable delivery URL: the public id is the book slug, so re-uploads overwrite and the URL never changes. */
export const coverUrl = (cloudName: string, slug: string, ext: string) =>
  `https://res.cloudinary.com/${cloudName}/image/upload/${COVER_FOLDER}/${slug}.${ext}`;

/** Finds the legacy file by name, ignoring case (the dump and the disk disagree on `.PNG` vs `.png`). */
export function findCoverFile(filesDirs: string | string[], filename: string): string | null {
  const want = filename.toLowerCase();
  for (const dir of [filesDirs].flat()) {
    if (!existsSync(dir)) continue;
    const hit = readdirSync(dir).find((f) => f.toLowerCase() === want);
    if (hit) return join(dir, hit);
  }
  return null;
}

export interface CoverReport {
  /** Cover URL by book slug, for books whose image was uploaded. */
  urls: Map<string, string>;
  /** Books whose cover file is not on disk. */
  missing: { slug: string; filename: string }[];
}

/**
 * Uploads each book's cover to `kcom/books/<slug>` (overwrite, so a second run changes nothing).
 * With no `auth` nothing is uploaded (a dry run): covers are only looked up on disk.
 */
export async function uploadCovers(
  books: BookRecord[],
  filesDirs: string | string[],
  auth: CloudinaryAuth | undefined,
  fetchFn: typeof fetch = fetch,
): Promise<CoverReport> {
  const urls = new Map<string, string>();
  const missing: CoverReport["missing"] = [];
  for (const book of books) {
    const name = book.cover?.filename;
    if (!name) continue;
    const file = findCoverFile(filesDirs, name);
    if (!file) {
      missing.push({ slug: book.slug, filename: name });
      continue;
    }
    if (!auth) continue;
    const params = {
      folder: COVER_FOLDER,
      overwrite: "true",
      public_id: book.slug,
      timestamp: String(Math.floor(Date.now() / 1000)),
    };
    const form = new FormData();
    form.set("file", new Blob([readFileSync(file)]), name);
    for (const [k, v] of Object.entries(params)) form.set(k, v);
    form.set("api_key", auth.apiKey);
    form.set("signature", sign(params, auth.apiSecret));
    const res = await fetchFn(`https://api.cloudinary.com/v1_1/${auth.cloudName}/image/upload`, {
      method: "POST",
      body: form,
    });
    if (!res.ok)
      throw new Error(
        `Cloudinary upload failed for ${book.slug}: ${res.status} ${await res.text()}`,
      );
    const { format } = (await res.json()) as { format?: string };
    urls.set(book.slug, coverUrl(auth.cloudName, book.slug, format ?? "png"));
  }
  return { urls, missing };
}
