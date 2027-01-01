import { createHash } from "node:crypto";

export type CloudinaryConfig = {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  /** Optional name of a signed upload preset (folder, allowed formats, max size) set up in Cloudinary. */
  uploadPreset?: string;
  /** Optional signed preset for PDF (raw file) uploads; kept apart because the image preset restricts formats. */
  documentUploadPreset?: string;
};

/** Reads Cloudinary settings from env; undefined when not fully configured. */
export function cloudinaryFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): CloudinaryConfig | undefined {
  const cloudName = env.CLOUDINARY_CLOUD_NAME;
  const apiKey = env.CLOUDINARY_API_KEY;
  const apiSecret = env.CLOUDINARY_API_SECRET;
  const uploadPreset = env.CLOUDINARY_UPLOAD_PRESET;
  const documentUploadPreset = env.CLOUDINARY_DOCUMENT_UPLOAD_PRESET;
  return cloudName && apiKey && apiSecret
    ? {
        cloudName,
        apiKey,
        apiSecret,
        ...(uploadPreset ? { uploadPreset } : {}),
        ...(documentUploadPreset ? { documentUploadPreset } : {}),
      }
    : undefined;
}

/** Cloudinary's signature: SHA-1 of the sorted `k=v` params joined by `&`, plus the secret. */
export function signParams(params: Record<string, string | number>, apiSecret: string) {
  const toSign = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  return createHash("sha1")
    .update(toSign + apiSecret)
    .digest("hex");
}

/** How long to wait for Cloudinary before giving up, so a hung request can't hold the API. */
export const CLOUDINARY_TIMEOUT_MS = 10_000;

/** Signed upload params for a server-side upload; the file itself is added by the caller. */
type UploadParams = Record<string, string | number>;

/**
 * Uploads a file from the API to Cloudinary with a signed request.
 * Resolves to the image's secure URL; throws on any Cloudinary error.
 */
export async function uploadToCloudinary(
  cloudinary: CloudinaryConfig,
  file: Blob,
  params: UploadParams,
  now = Date.now(),
): Promise<{ secureUrl: string }> {
  const signed = { ...params, timestamp: Math.floor(now / 1000) };
  const form = new FormData();
  form.append("file", file);
  form.append("api_key", cloudinary.apiKey);
  form.append("signature", signParams(signed, cloudinary.apiSecret));
  for (const [k, v] of Object.entries(signed)) form.append(k, String(v));
  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudinary.cloudName}/image/upload`, {
    method: "POST",
    body: form,
    signal: AbortSignal.timeout(CLOUDINARY_TIMEOUT_MS),
  });
  const body = (await res.json().catch(() => null)) as { secure_url?: string } | null;
  if (!res.ok || !body?.secure_url) {
    throw new Error(`cloudinary upload failed with status ${res.status}`);
  }
  return { secureUrl: body.secure_url };
}

/** Deletes an image by public ID. A missing image counts as deleted. */
export async function destroyOnCloudinary(
  cloudinary: CloudinaryConfig,
  publicId: string,
  now = Date.now(),
): Promise<void> {
  const signed = { invalidate: "true", public_id: publicId, timestamp: Math.floor(now / 1000) };
  const form = new FormData();
  form.append("api_key", cloudinary.apiKey);
  form.append("signature", signParams(signed, cloudinary.apiSecret));
  for (const [k, v] of Object.entries(signed)) form.append(k, String(v));
  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudinary.cloudName}/image/destroy`, {
    method: "POST",
    body: form,
    signal: AbortSignal.timeout(CLOUDINARY_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`cloudinary destroy failed with status ${res.status}`);
}
