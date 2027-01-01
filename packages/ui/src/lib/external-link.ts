/** Shared by ButtonLink (`external`) and the Astro ExternalLink so the icon and the screen-reader text stay in one place. */
export const OPENS_IN_NEW_TAB = "(opens in a new tab)";

/** An arrow pointing north-east out of a box, drawn on a 24 x 24 grid. */
export const EXTERNAL_LINK_ICON_PATHS = [
  "M14 4h6v6",
  "M20 4l-9 9",
  "M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5",
] as const;
