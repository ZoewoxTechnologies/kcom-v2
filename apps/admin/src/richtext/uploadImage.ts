import { imageUploadConfig } from "@kcom/media";
import { signedUpload, UploadError } from "../uploads/signedUpload";
import type { UploadedFile } from "../uploads/signedUpload";

export { UploadError };

export type UploadedImage = UploadedFile;

/** Checks the file against the shared upload rules; returns an error message or null.
    Both messages state the whole rule. `noun` names the file in the size message, such as "Photo". */
export function validateImageFile(file: File, noun = "Image"): string | null {
  const rule = `Use a PNG, JPEG or WebP image, up to ${Math.round(imageUploadConfig.maxBytes / 1024 / 1024)} MB.`;
  if (!(file.type in imageUploadConfig.allowedTypes)) return rule;
  if (file.size > imageUploadConfig.maxBytes) return `${noun} is too large. ${rule}`;
  return null;
}

/** Signs with the API, then posts straight to Cloudinary. Resolves to the secure image URL and its size. */
export async function uploadImage(
  file: File,
  onProgress?: (fraction: number) => void,
): Promise<UploadedImage> {
  const invalid = validateImageFile(file);
  if (invalid) throw new UploadError(invalid);
  return signedUpload(file, onProgress);
}
