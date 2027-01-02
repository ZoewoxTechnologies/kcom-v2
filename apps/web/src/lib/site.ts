import { ministryName } from "@kcom/brand";

export const siteName = ministryName;
// The old site's footer and first post date from 2013; the earliest capsule is later.
export const copyrightStartYear = 2013;

export function pageTitle(title?: string): string {
  return title ? `${title} | ${siteName}` : siteName;
}

export const footerColumns = [
  {
    heading: "Read",
    links: [
      { label: "Today’s Capsule", href: "/capsules/today" },
      { label: "Archive", href: "/capsules" },
      { label: "Blog", href: "/blog" },
      { label: "Events", href: "/events" },
    ],
  },
  {
    heading: "Ministry",
    links: [
      { label: "About", href: "/about" },
      { label: "Partner With Us", href: "/partner" },
    ],
  },
] as const;
