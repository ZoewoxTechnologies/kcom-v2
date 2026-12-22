import { pdfUploadConfig } from "@kcom/media";
import { signedUpload, UploadError } from "./signedUpload";
import type { UploadedFile } from "./signedUpload";

/** Checks a PDF against the shared upload rules; returns an error message or null. */
export function validatePdfFile(file: File): string | null {
  const rule = `Use a PDF file, up to ${Math.round(pdfUploadConfig.maxBytes / 1024 / 1024)} MB.`;
  if (file.type !== pdfUploadConfig.contentType) return rule;
  if (file.size > pdfUploadConfig.maxBytes) return `The file is too large. ${rule}`;
  return null;
}

/** Signs with the API, then posts straight to Cloudinary. Resolves to the secure file URL in `src`. */
export async function uploadPdf(
  file: File,
  onProgress?: (fraction: number) => void,
): Promise<UploadedFile> {
  const invalid = validatePdfFile(file);
  if (invalid) throw new UploadError(invalid);
  return signedUpload(file, onProgress);
}
