import type { AnchorHTMLAttributes } from "react";
import { EXTERNAL_LINK_ICON_PATHS, OPENS_IN_NEW_TAB } from "../lib/external-link";
import type { ButtonSize, ButtonVariant } from "./Button";

export interface ButtonLinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  href: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Opens in a new tab: adds a small arrow and tells screen readers. */
  external?: boolean;
}

/** A link that looks like a Button, for navigation such as mailto: or downloads. Use variant="tertiary" for a
    plain text link.
    Import "@kcom/ui/button.css"; with `external`, also "@kcom/ui/external-link.css" and "@kcom/ui/a11y.css". */
export function ButtonLink({
  variant = "primary",
  size = "sm",
  external = false,
  className,
  children,
  ...rest
}: ButtonLinkProps) {
  const classes = ["kc-btn", `kc-btn--${variant}`, size !== "sm" && `kc-btn--${size}`, className]
    .filter(Boolean)
    .join(" ");
  return (
    <a
      {...rest}
      className={classes}
      {...(external && { target: "_blank", rel: "noopener noreferrer" })}
    >
      <span className="kc-btn__label">{children}</span>
      {external && (
        <>
          <svg
            className="kc-external-icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            focusable="false"
          >
            {EXTERNAL_LINK_ICON_PATHS.map((d) => (
              <path key={d} d={d} />
            ))}
          </svg>{" "}
          <span className="kc-visually-hidden">{OPENS_IN_NEW_TAB}</span>
        </>
      )}
    </a>
  );
}
