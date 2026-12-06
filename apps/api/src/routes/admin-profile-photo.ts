import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { eq } from "drizzle-orm";
import { users, type CapsuleDb } from "@kcom/db";
import { imageUploadConfig } from "@kcom/media";
import { HttpError } from "../errors.js";
import { overLimit } from "../rate-limit.js";
import type { AuthEnv } from "../require-permission.js";
import {
  destroyOnCloudinary,
  uploadToCloudinary,
  type CloudinaryConfig,
} from "../uploads/cloudinary.js";

const { allowedTypes, maxBytes } = imageUploadConfig;

/** Photo changes allowed per user per window. */
const RATE_LIMIT = { max: 10, windowMs: 60_000 };

/** Side of the square the photo is cropped to on Cloudinary, in pixels. */
export const PHOTO_SIZE = 512;

/** One fixed image per user, so a new photo replaces the old one in place. */
export const photoPublicId = (userId: string) => `kcom/avatars/${userId}`;

/** Room for the multipart envelope around the file. */
const ENVELOPE_BYTES = 64 * 1024;

/** True when the file's first bytes match its declared type, so a renamed file is refused. */
function matchesType(head: Uint8Array, type: string) {
  const ascii = (from: number, to: number) => String.fromCharCode(...head.subarray(from, to));
  switch (type) {
    case "image/png":
      return head[0] === 0x89 && ascii(1, 4) === "PNG";
    case "image/jpeg":
      return head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    case "image/webp":
      return ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP";
    default:
      return false;
  }
}

/**
 * The signed-in user's own profile photo. Unlike content images, the file
 * passes through the API so its type and size are checked here, then it is
 * sent to Cloudinary cropped to a square around the face and saved on the
 * user's `image`. Removing deletes it on Cloudinary and clears `image`.
 */
export function adminProfilePhotoRoutes(db: CapsuleDb, cloudinary: CloudinaryConfig | undefined) {
  const ready = () => {
    if (!cloudinary) {
      throw new HttpError(503, "uploads_unavailable", "uploads are not configured");
    }
    return cloudinary;
  };
  const throttle = async (userId: string) => {
    if (await overLimit(db, `profile-photo:${userId}`, RATE_LIMIT)) {
      throw new HttpError(429, "rate_limited", "too many photo changes, try again shortly");
    }
  };

  return new Hono<AuthEnv>()
    .put(
      "/",
      bodyLimit({
        maxSize: maxBytes + ENVELOPE_BYTES,
        onError: () => {
          throw new HttpError(422, "file_too_large", `file must be at most ${maxBytes} bytes`);
        },
      }),
      async (c) => {
        const config = ready();
        const form = await c.req.formData().catch(() => {
          throw new HttpError(400, "invalid_request", "send the photo as multipart form data");
        });
        const file = form.get("file");
        if (!(file instanceof Blob)) {
          throw new HttpError(400, "invalid_request", "a file is required");
        }
        if (!(file.type in allowedTypes)) {
          throw new HttpError(422, "unsupported_type", "use a PNG, JPEG or WebP image");
        }
        if (file.size > maxBytes) {
          throw new HttpError(422, "file_too_large", `file must be at most ${maxBytes} bytes`);
        }
        const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
        if (!matchesType(head, file.type)) {
          throw new HttpError(422, "unsupported_type", "the file is not the image type it claims");
        }
        const { id } = c.var.user;
        await throttle(id);
        // A Cloudinary failure surfaces as a reported 500 and leaves the old photo in place.
        const { secureUrl } = await uploadToCloudinary(config, file, {
          public_id: photoPublicId(id),
          overwrite: "true",
          invalidate: "true",
          transformation: `c_fill,g_face,w_${PHOTO_SIZE},h_${PHOTO_SIZE}`,
          context: `uploaded_by=${id}`,
        });
        await db
          .update(users)
          .set({ image: secureUrl, updatedAt: new Date() })
          .where(eq(users.id, id));
        return c.json({ image: secureUrl });
      },
    )
    .delete("/", async (c) => {
      const config = ready();
      const { id } = c.var.user;
      await throttle(id);
      try {
        await destroyOnCloudinary(config, photoPublicId(id));
      } catch (err) {
        // The photo stops showing either way; an orphaned file is only storage.
        console.error("profile photo delete failed:", err);
      }
      await db.update(users).set({ image: null, updatedAt: new Date() }).where(eq(users.id, id));
      return c.body(null, 204);
    });
}
