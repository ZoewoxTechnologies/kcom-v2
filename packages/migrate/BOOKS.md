# Importing the legacy books

```bash
DATABASE_URL=postgres://... CLOUDINARY_CLOUD_NAME=... CLOUDINARY_API_KEY=... CLOUDINARY_API_SECRET=... \
  pnpm --filter @kcom/migrate import:books [--dry-run] [--since=2026-01-31T00:00:00Z]
```

`kcom_books` nodes become `books` rows, matched on the legacy node id (`books.legacy_nid`). The body
becomes the rich-text description, the year comes from the title (else the node date), the order is
the node order (oldest first), and rows are published.

- A book is inserted only when missing. An existing one is left alone unless its legacy node changed
  after `--since`, so editors' changes survive a rerun. An empty cover is filled in, never replaced.
- A slug already held by another book (an editor's, or another legacy node) stops the run before
  anything is written, and the error names the slug.
- Covers are looked up by file name (case-insensitive) in `LEGACY_FILES` and `data/legacy/private`
  and uploaded to Cloudinary as `kcom/books/<slug>` (overwrite, stable URL). `--dry-run` only checks
  that the files exist and uploads nothing. Missing files are listed under `covers.missing`.
- Legacy books have no author, price or buy link, and the PDF has no column; each PDF is listed in
  `issues`. Old book URLs redirect to `/books` (see `pnpm import`).

Env: `DATABASE_URL`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (optional: no upload without all three), `EXTRACT_DIR`, `LEGACY_FILES`.
