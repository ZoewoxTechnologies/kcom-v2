import { useId } from "react";
import { Button, ButtonLink } from "@kcom/ui";
import type { UploadedFile } from "../uploads/signedUpload";
import { useFileUpload } from "./useFileUpload";

export interface FileUploadFieldProps {
  label: string;
  /** Current file URL, or null when none. */
  value: string | null;
  onChange: (url: string | null) => void;
  /** Uploads the file and resolves to its URL in `src`. */
  upload: (file: File, onProgress: (fraction: number) => void) => Promise<UploadedFile>;
  /** Returns an error message for a file that should not be uploaded, or null. */
  validate: (file: File) => string | null;
  /** The input's `accept` attribute, such as "application/pdf". */
  accept: string;
  /** What the file is called in buttons, such as "PDF". */
  noun: string;
  help?: string;
  disabled?: boolean;
  optional?: boolean;
}

/** Pick, upload and show one file, with a link to the current one. Uploads straight to Cloudinary through the admin API. */
export function FileUploadField({
  label,
  value,
  onChange,
  upload,
  validate,
  accept,
  noun,
  help,
  disabled,
  optional,
}: FileUploadFieldProps) {
  const id = useId();
  const { input, progress, error, pick } = useFileUpload({ upload, validate, onChange, noun });

  return (
    <div className="kc-upload-field">
      <span className="kc-label" id={`${id}-label`}>
        {label}
        {optional && <span className="kc-field__marker"> (optional)</span>}
      </span>
      {value && (
        <ButtonLink external variant="tertiary" className="kc-upload-field__current" href={value}>
          View current {noun}
        </ButtonLink>
      )}
      <div className="kc-upload-field__actions">
        <Button
          variant="secondary"
          disabled={disabled || progress !== null}
          onClick={() => input.current?.click()}
        >
          {progress !== null
            ? `Uploading ${Math.round(progress * 100)}%`
            : value
              ? `Replace ${noun}`
              : `Choose ${noun}`}
        </Button>
        {value && (
          <Button variant="tertiary" disabled={disabled} onClick={() => onChange(null)}>
            Remove
          </Button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        hidden
        accept={accept}
        aria-labelledby={`${id}-label`}
        onChange={(e) => void pick(e.target.files?.[0])}
      />
      {help && !error && <span className="kc-upload-field__help">{help}</span>}
      {error && (
        <span className="kc-upload-field__error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
