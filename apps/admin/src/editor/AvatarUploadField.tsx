import { useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Avatar, Button, Menu, MenuItem, MenuSeparator, Tooltip, type AvatarSize } from "@kcom/ui";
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
  /** Shown beside the avatar, such as the person's name. */
  children?: ReactNode;
}

const EDIT = "Edit photo";
const HINT = `PNG, JPEG or WebP, up to ${Math.round(imageUploadConfig.maxBytes / 1024 / 1024)} MB.`;

const pencil = (
  <svg
    viewBox="0 0 24 24"
    width="16"
    height="16"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
  </svg>
);

/**
 * An avatar with a pencil button on its edge. With a photo set the pencil opens a menu
 * (upload or remove); without one it opens the file picker. Initials show when there is
 * no photo. Progress and errors show under the avatar.
 */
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
  const statusId = `${id}-status`;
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
    const invalid = validateImageFile(file, "Photo");
    if (invalid) return setError(invalid);
    void run("upload", () => upload(file));
  };

  const browse = () => input.current?.click();
  const status =
    error ?? (busy === "upload" ? "Uploading…" : busy === "remove" ? "Removing…" : null);

  return (
    <div className="kc-avatar-field">
      <div className="kc-avatar-field__avatar">
        <Avatar name={name} src={src ?? undefined} size={size} />
        <div className="kc-avatar-field__edit-wrap">
          {src && !busy && !disabled ? (
            <Tooltip label={EDIT}>
              <Menu
                trigger={pencil}
                triggerVariant="secondary"
                triggerClassName="kc-avatar-field__edit"
                triggerLabel={EDIT}
                hideChevron
              >
                <MenuItem onClick={browse}>Upload photo</MenuItem>
                <MenuItem
                  variant="danger"
                  onClick={() => void run("remove", async () => (await remove(), null))}
                >
                  Remove photo
                </MenuItem>
                <MenuSeparator />
                <p className="kc-field__help kc-avatar-field__caption">{HINT}</p>
              </Menu>
            </Tooltip>
          ) : (
            // No menu: the pencil opens the file picker and its tooltip gives the file rules.
            <Tooltip label={`Upload photo: ${HINT}`}>
              <Button
                variant="secondary"
                size="sm"
                className="kc-icon-btn kc-avatar-field__edit"
                aria-label={EDIT}
                aria-describedby={status ? statusId : undefined}
                disabled={disabled || busy !== null}
                onClick={browse}
              >
                {pencil}
              </Button>
            </Tooltip>
          )}
        </div>
      </div>
      {children && <div className="kc-avatar-field__body">{children}</div>}
      {status && (
        <p
          id={statusId}
          className={`${error ? "kc-field__error" : "kc-field__help"} kc-avatar-field__status`}
          role={error ? "alert" : "status"}
        >
          {status}
        </p>
      )}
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
