import { signedUpload, UploadError } from "../uploads/signedUpload";
import type { UploadedFile } from "../uploads/signedUpload";
import { validateImageFile } from "../uploads/validateImageFile";

/** Signs with the API, then posts straight to Cloudinary. Resolves to the secure image URL and its size. */
export async function uploadImage(
  file: File,
  onProgress?: (fraction: number) => void,
): Promise<UploadedFile> {
  const invalid = validateImageFile(file);
  if (invalid) throw new UploadError(invalid);
  return signedUpload(file, onProgress);
}
