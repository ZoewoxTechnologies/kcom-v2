/** Image upload rules, shared so the API and the admin UI agree. */
export const imageUploadConfig = {
  /** Allowed upload types, mapped to the file extension Cloudinary expects. */
  allowedTypes: { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" },
  /** Largest accepted file, in bytes. */
  maxBytes: 5 * 1024 * 1024,
} as const;

/** PDF upload rules, shared so the API and the admin UI agree. PDFs are stored as Cloudinary raw files. */
export const pdfUploadConfig = {
  contentType: "application/pdf",
  /** Largest accepted file, in bytes. Kept within Cloudinary's raw file limit on free plans. */
  maxBytes: 10 * 1024 * 1024,
} as const;

const RAW_MARKER = "/raw/upload/";

/**
 * True for an https Cloudinary raw file delivery URL (exact host match), the
 * only kind of stored PDF URL. With a `cloudName`, the path must also start
 * with `/<cloudName>/raw/upload/`.
 */
export function isCloudinaryPdfUrl(value: string, cloudName?: string): boolean {
  try {
    const u = new URL(value);
    return (
      u.protocol === "https:" &&
      u.hostname === CLOUDINARY_HOST &&
      u.pathname.toLowerCase().endsWith(".pdf") &&
      (cloudName
        ? u.pathname.startsWith(`/${cloudName}${RAW_MARKER}`)
        : u.pathname.includes(RAW_MARKER))
    );
  } catch {
    return false;
  }
}

/**
 * A name Cloudinary accepts after `fl_attachment:`, which answers 400 to full stops, to
 * apostrophes even when encoded, and to non-ASCII letters. Accents are stripped from letters
 * and apostrophes dropped, so words stay whole.
 */
const attachmentName = (name: string) =>
  name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/['’‘]/g, "")
    .replace(/[^A-Za-z0-9_-]+/g, " ")
    .trim();

/**
 * A delivery URL that makes the browser save the file instead of showing it
 * (Cloudinary's `fl_attachment`), as `<name>.pdf` when a usable name is given.
 * Other URLs are returned unchanged.
 */
export function downloadUrl(url: string, name = ""): string {
  if (!isCloudinaryPdfUrl(url) || /\/fl_attachment[:/]/.test(url)) return url;
  const i = url.indexOf(RAW_MARKER) + RAW_MARKER.length;
  const clean = attachmentName(name);
  const flag = clean ? `fl_attachment:${encodeURIComponent(clean)}` : "fl_attachment";
  return `${url.slice(0, i)}${flag}/${url.slice(i)}`;
}

export type ImageContentType = keyof typeof imageUploadConfig.allowedTypes;

export type ImageTransform = {
  width?: number;
  height?: number;
  /** "limit" never upscales and keeps the aspect ratio; "fill" crops to exact size. */
  fit?: "limit" | "fill";
  /** Output format; "auto" lets Cloudinary pick the best one per browser. */
  format?: "auto" | "webp" | "avif" | "jpg" | "png";
  quality?: "auto" | number;
};

const CLOUDINARY_HOST = "res.cloudinary.com";
const MARKER = "/image/upload/";

/**
 * True for an https Cloudinary image delivery URL (exact host match). With a
 * `cloudName`, the path must also start with `/<cloudName>/image/upload/`.
 */
export function isCloudinaryImageUrl(value: string, cloudName?: string): boolean {
  try {
    const u = new URL(value);
    return (
      u.protocol === "https:" &&
      u.hostname === CLOUDINARY_HOST &&
      (cloudName ? u.pathname.startsWith(`/${cloudName}${MARKER}`) : u.pathname.includes(MARKER))
    );
  } catch {
    return false;
  }
}

/**
 * Builds a resized/reformatted delivery URL from a stored Cloudinary URL.
 * URLs that are not Cloudinary uploads are returned unchanged.
 */
export function imageUrl(url: string, t: ImageTransform = {}): string {
  if (!isCloudinaryImageUrl(url)) return url;
  const i = url.indexOf(MARKER);
  const parts: string[] = [];
  if (t.width || t.height) parts.push(`c_${t.fit ?? "limit"}`);
  if (t.width) parts.push(`w_${Math.round(t.width)}`);
  if (t.height) parts.push(`h_${Math.round(t.height)}`);
  parts.push(`f_${t.format ?? "auto"}`, `q_${t.quality ?? "auto"}`);
  const head = url.slice(0, i + MARKER.length);
  return `${head}${parts.join(",")}/${url.slice(i + MARKER.length)}`;
}

/** `srcset` string for responsive images, one entry per width. */
export function imageSrcSet(url: string, widths: number[], t: Omit<ImageTransform, "width"> = {}) {
  return widths.map((w) => `${imageUrl(url, { ...t, width: w })} ${w}w`).join(", ");
}
