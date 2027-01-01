import { useId } from "react";
import { Button } from "@kcom/ui";
import { uploadImage as defaultUpload } from "../richtext/uploadImage";
import { validateImageFile } from "../uploads/validateImageFile";
import type { UploadedFile } from "../uploads/signedUpload";
import { useFileUpload } from "./useFileUpload";

export interface ImageUploadFieldProps {
  label: string;
  /** Current image URL, or null when none. */
  value: string | null;
  onChange: (url: string | null) => void;
  help?: string;
  upload?: (file: File, onProgress: (fraction: number) => void) => Promise<UploadedFile>;
  disabled?: boolean;
  /** Show an "(optional)" marker beside the label. */
  optional?: boolean;
  /** Show the label above the field. Off by default, for pages that put their own heading above it. */
  visibleLabel?: boolean;
  /** Shape of the preview, width over height. Default 16/9; use 1 for portraits. */
  aspectRatio?: number;
  /** "contain" shows the whole image in the preview, e.g. for posters with text. Default "cover". */
  fit?: "cover" | "contain";
}

/** Pick, upload and preview one image. Uploads straight to Cloudinary through the admin API. */
export function ImageUploadField({
  label,
  value,
  onChange,
  help,
  upload = defaultUpload,
  disabled,
  optional,
  visibleLabel,
  aspectRatio = 16 / 9,
  fit = "cover",
}: ImageUploadFieldProps) {
  const id = useId();
  const { input, progress, error, pick } = useFileUpload({
    upload,
    validate: validateImageFile,
    onChange,
    noun: "image",
  });

  return (
    <div className="kc-upload-field">
      <span className={visibleLabel ? "kc-label" : "kc-upload-field__label"} id={`${id}-label`}>
        {label}
        {optional && <span className="kc-field__marker"> (optional)</span>}
      </span>
      {value && (
        <img
          className={`kc-upload-field__preview${aspectRatio <= 1 ? " kc-upload-field__preview--narrow" : ""}${fit === "contain" ? " kc-upload-field__preview--contain" : ""}`}
          style={{ aspectRatio }}
          src={value}
          alt=""
        />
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
              ? "Replace image"
              : "Choose image"}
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
        accept="image/png,image/jpeg,image/webp"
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
