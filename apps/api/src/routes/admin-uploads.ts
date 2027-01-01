import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import { z } from "zod";
import { imageUploadConfig, pdfUploadConfig } from "@kcom/media";
import { HttpError } from "../errors.js";
import { requireCan, type AuthEnv } from "../require-permission.js";
import { validate } from "../validate.js";
import { signParams, type CloudinaryConfig } from "../uploads/cloudinary.js";

const { allowedTypes } = imageUploadConfig;

/** Signing requests allowed per user per window. */
const RATE_LIMIT = { max: 20, windowMs: 60_000 };

/** What the browser may ask to upload: the image types and PDF. */
const signableTypes = new Set<string>([...Object.keys(allowedTypes), pdfUploadConfig.contentType]);

/**
 * Where uploads go in the shared Cloudinary account. Signed, so the folder does not depend on how a preset
 * is set up in the dashboard: a signed `folder` replaces the preset's own folder rather than adding to it.
 */
const UPLOAD_FOLDERS = {
  image: "projects/kcom/images",
  pdf: "projects/kcom/documents",
} as const;

const signBody = z.strictObject({
  contentType: z.string().refine((t) => signableTypes.has(t), "unsupported content type"),
  size: z.number().int().positive(),
});

/**
 * Signed direct uploads: the browser asks for a signature, then posts the file
 * straight to Cloudinary, so image bytes never pass through this API. The
 * Cloudinary upload response carries `secure_url`, `width` and `height`.
 *
 * The signed `folder` keeps files under this project's folders in the shared account. The signed
 * `upload_preset` (created in Cloudinary, signed mode) enforces allowed formats and maximum file size;
 * the browser cannot change any of them. The declared type and size are also checked here for fast
 * feedback. `context` records which user uploaded the asset.
 */
export function adminUploadRoutes(cloudinary: CloudinaryConfig | undefined) {
  const hits = new Map<string, number[]>();
  const limited = (userId: string, now: number) => {
    const recent = (hits.get(userId) ?? []).filter((t) => now - t < RATE_LIMIT.windowMs);
    recent.push(now);
    hits.set(userId, recent);
    return recent.length > RATE_LIMIT.max;
  };
  // Drop users with no recent hits so the map cannot grow without bound.
  const sweep = (now: number) => {
    for (const [id, times] of hits) {
      if (times.every((t) => now - t >= RATE_LIMIT.windowMs)) hits.delete(id);
    }
  };

  return new Hono<AuthEnv>().post(
    "/sign",
    requireCan("content:write"),
    validate("json", signBody),
    (c) => {
      const { size, contentType } = c.req.valid("json");
      const isPdf = contentType === pdfUploadConfig.contentType;
      const maxBytes = isPdf ? pdfUploadConfig.maxBytes : imageUploadConfig.maxBytes;
      const preset = isPdf ? cloudinary?.documentUploadPreset : cloudinary?.uploadPreset;
      if (size > maxBytes) {
        throw new HttpError(422, "file_too_large", `file must be at most ${maxBytes} bytes`);
      }
      if (!cloudinary || (isPdf && !preset)) {
        throw new HttpError(503, "uploads_unavailable", "uploads are not configured");
      }
      const now = Date.now();
      sweep(now);
      if (limited(c.var.user.id, now)) {
        c.header("Retry-After", String(Math.ceil(RATE_LIMIT.windowMs / 1000)));
        throw new HttpError(429, "rate_limited", "too many upload requests, try again shortly");
      }
      const params = {
        context: `uploaded_by=${c.var.user.id}`,
        timestamp: Math.floor(now / 1000),
        folder: isPdf ? UPLOAD_FOLDERS.pdf : UPLOAD_FOLDERS.image,
        // A random name ending in .pdf, so the stored URL can be checked and the file downloads as a PDF.
        ...(isPdf ? { public_id: `${randomUUID()}.pdf` } : {}),
        ...(preset ? { upload_preset: preset } : {}),
      };
      return c.json({
        uploadUrl: `https://api.cloudinary.com/v1_1/${cloudinary.cloudName}/${isPdf ? "raw" : "image"}/upload`,
        apiKey: cloudinary.apiKey,
        signature: signParams(params, cloudinary.apiSecret),
        params,
        maxBytes,
      });
    },
  );
}
