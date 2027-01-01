import { useRef, useState } from "react";
import type { UploadedFile } from "../uploads/signedUpload";

export interface UseFileUploadOptions {
  /** Uploads the file and resolves to its URL in `src`. */
  upload: (file: File, onProgress: (fraction: number) => void) => Promise<UploadedFile>;
  /** Returns an error message for a file that should not be uploaded, or null. */
  validate: (file: File) => string | null;
  onChange: (url: string) => void;
  /** What the file is called in the failure message, such as "image" or "PDF". */
  noun: string;
}

/**
 * The pick, validate and upload steps shared by the image and file fields. Attach `input` to the
 * hidden file input and call `pick` with the chosen file.
 */
export function useFileUpload({ upload, validate, onChange, noun }: UseFileUploadOptions) {
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    const invalid = validate(file);
    if (invalid) return setError(invalid);
    setError(null);
    setProgress(0);
    try {
      const { src } = await upload(file, setProgress);
      onChange(src);
    } catch {
      setError(`Couldn’t upload the ${noun}. Try again.`);
    } finally {
      setProgress(null);
      if (input.current) input.current.value = "";
    }
  };

  return { input, progress, error, pick };
}
