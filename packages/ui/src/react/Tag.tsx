import type { AnchorHTMLAttributes, HTMLAttributes } from "react";

export type TagSize = "sm" | "md";

export type TagProps = { size?: TagSize } & (
  | ({ href: string } & AnchorHTMLAttributes<HTMLAnchorElement>)
  | ({ href?: undefined } & HTMLAttributes<HTMLSpanElement>)
);

/** Tag or series chip; a link when `href` is given. `size="sm"` matches a status Badge. Import "@kcom/ui/badge.css". */
export function Tag({ size = "md", className, ...props }: TagProps) {
  const classes = ["kc-tag", size !== "md" && `kc-tag--${size}`, className]
    .filter(Boolean)
    .join(" ");
  if (props.href !== undefined) {
    return <a {...props} className={classes} />;
  }
  return <span {...props} className={classes} />;
}
