import { useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Avatar, Button, type AvatarSize } from "@kcom/ui";
import { imageUploadConfig } from "@kcom/media";
import { validateImageFile } from "../richtext/uploadImage";

export interface AvatarUploadFieldProps {
  /** Whose photo it is; used for the alt text and the initials fallback. */
  name: string;
  /** Current photo URL, or null when none. */
  src: string | null;
  /** Saves the file and resolves to the new photo URL. */
  upload: (file: File) => Promise<string>;
  /** Clears the saved photo. */
  remove: () => Promise<void>;
  /** Called with the new photo URL, or null after removal, once saved. */
  onChange: (src: string | null) => void;
  size?: AvatarSize;
  disabled?: boolean;
  /** Shown beside the avatar, above the buttons, such as the person's name. */
  children?: ReactNode;
}

/** An avatar with "Change photo" and "Remove" beside it. Initials show when there is no photo. */
export function AvatarUploadField({
  name,
  src,
  upload,
  remove,
  onChange,
  size = "lg",
  disabled,
  children,
}: AvatarUploadFieldProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"upload" | "remove" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (kind: "upload" | "remove", work: () => Promise<string | null>) => {
    setError(null);
    setBusy(kind);
    try {
      onChange(await work());
    } catch {
      setError(
        kind === "upload"
          ? "Couldn’t upload the photo. Try again."
          : "Couldn’t remove the photo. Try again.",
      );
    } finally {
      setBusy(null);
      if (input.current) input.current.value = "";
    }
  };

  const pick = (file: File | undefined) => {
    if (!file) return;
    const invalid = validateImageFile(file);
    if (invalid) return setError(invalid.replace("Image", "Photo"));
    void run("upload", () => upload(file));
  };

  return (
    <div className="kc-avatar-field">
      <Avatar name={name} src={src ?? undefined} size={size} />
      <div className="kc-avatar-field__body">
        {children}
        <div className="kc-avatar-field__actions">
          <Button
            variant="secondary"
            size="sm"
            disabled={disabled || busy !== null}
            aria-describedby={`${id}-hint`}
            onClick={() => input.current?.click()}
          >
            {busy === "upload" ? "Uploading…" : "Change photo"}
          </Button>
          {src && (
            <Button
              variant="tertiary"
              size="sm"
              disabled={disabled || busy !== null}
              onClick={() => void run("remove", async () => (await remove(), null))}
            >
              {busy === "remove" ? "Removing…" : "Remove"}
            </Button>
          )}
        </div>
        {error ? (
          <span className="kc-avatar-field__error" role="alert">
            {error}
          </span>
        ) : (
          <span className="kc-avatar-field__hint" id={`${id}-hint`}>
            PNG, JPEG or WebP, up to {Math.round(imageUploadConfig.maxBytes / 1024 / 1024)} MB.
          </span>
        )}
      </div>
      <input
        ref={input}
        type="file"
        hidden
        accept={Object.keys(imageUploadConfig.allowedTypes).join(",")}
        aria-label="Profile photo"
        onChange={(e) => pick(e.target.files?.[0])}
      />
    </div>
  );
}
