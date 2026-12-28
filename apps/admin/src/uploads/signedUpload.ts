import type { ImageContentType, pdfUploadConfig } from "@kcom/media";

const apiUrl = () => (import.meta.env.VITE_API_URL ?? "http://localhost:3000").replace(/\/$/, "");

interface SignResponse {
  uploadUrl: string;
  apiKey: string;
  signature: string;
  params: Record<string, string | number>;
  maxBytes: number;
}

/** What Cloudinary reports back: the secure URL, plus the size for images. */
export interface UploadedFile {
  src: string;
  width?: number;
  height?: number;
}

export class UploadError extends Error {}

/**
 * Signs with the API, then posts straight to Cloudinary. The caller has already checked the
 * file against the shared rules. Resolves to the secure URL of the stored file.
 */
export async function signedUpload(
  file: File,
  onProgress?: (fraction: number) => void,
): Promise<UploadedFile> {
  const signRes = await fetch(`${apiUrl()}/admin/uploads/sign`, {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      contentType: file.type as ImageContentType | typeof pdfUploadConfig.contentType,
      size: file.size,
    }),
  });
  if (!signRes.ok) {
    throw new UploadError(
      signRes.status === 503
        ? "Uploads are not set up yet."
        : "Could not start the upload. Try again.",
    );
  }
  const sign = (await signRes.json()) as SignResponse;
  const form = new FormData();
  form.append("file", file);
  form.append("api_key", sign.apiKey);
  form.append("signature", sign.signature);
  for (const [k, v] of Object.entries(sign.params)) form.append(k, String(v));

  return new Promise<UploadedFile>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", sign.uploadUrl);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    xhr.onerror = () =>
      reject(new UploadError("Upload failed. Check your connection and try again."));
    xhr.onload = () => {
      try {
        const r = JSON.parse(xhr.responseText) as {
          secure_url?: string;
          width?: number;
          height?: number;
        };
        if (xhr.status >= 200 && xhr.status < 300 && r.secure_url) {
          return resolve({ src: r.secure_url, width: r.width, height: r.height });
        }
      } catch {
        /* fall through */
      }
      reject(new UploadError("Upload failed. Try again."));
    };
    xhr.send(form);
  });
}
