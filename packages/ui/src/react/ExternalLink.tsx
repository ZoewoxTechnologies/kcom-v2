import type { AnchorHTMLAttributes } from "react";
import { EXTERNAL_LINK_ICON_PATHS, OPENS_IN_NEW_TAB } from "../lib/external-link";

export interface ExternalLinkProps extends Omit<
  AnchorHTMLAttributes<HTMLAnchorElement>,
  "target" | "rel"
> {
  href: string;
}

/** A link that opens in a new tab: adds a small north-east arrow and tells screen readers it opens a new tab.
    Import "@kcom/ui/external-link.css" and "@kcom/ui/a11y.css". */
export function ExternalLink({ children, className, ...rest }: ExternalLinkProps) {
  return (
    <a {...rest} className={className} target="_blank" rel="noopener noreferrer">
      {children}{" "}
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
      </svg>
      <span className="kc-visually-hidden">{OPENS_IN_NEW_TAB}</span>
    </a>
  );
}
