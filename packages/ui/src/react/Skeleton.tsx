import type { CSSProperties, HTMLAttributes, ReactNode } from "react";
import { useDelayedVisible } from "./useDelayedVisible";

export type SkeletonShape = "line" | "block" | "circle";

export interface SkeletonProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  /** Announced to screen readers, e.g. "Loading capsules". */
  label: string;
  shape?: SkeletonShape;
  /** CSS length. Lines default to 100% wide, circles to 2.5rem. */
  width?: string;
  /** CSS length. Blocks default to 8rem tall, circles to 2.5rem. */
  height?: string;
  /** Milliseconds to stay hidden so fast loads never flash. */
  delay?: number;
}

function sizeStyle(width?: string, height?: string): CSSProperties {
  return {
    ...(width && { "--kc-skeleton-width": width }),
    ...(height && { "--kc-skeleton-height": height }),
  } as CSSProperties;
}

/** One status region, mounted at once and empty so screen readers register it; the label and the
    shapes are added after the delay, which is what gets announced. */
function Region({
  label,
  delay,
  className,
  children,
  ...rest
}: Omit<HTMLAttributes<HTMLDivElement>, "children"> & {
  label: string;
  delay?: number;
  children: ReactNode;
}) {
  const visible = useDelayedVisible(delay);
  return (
    <div {...rest} role="status" className={visible ? className : undefined}>
      {visible && (
        <>
          <span className="kc-visually-hidden">{label}</span>
          {children}
        </>
      )}
    </div>
  );
}

/** One shimmer shape (line, block or circle). Renders nothing for the first `delay` ms (300 by
    default). Import "@kcom/ui/loading.css" and "@kcom/ui/a11y.css". */
export function Skeleton({
  label,
  shape = "line",
  width,
  height,
  delay,
  style,
  className,
  ...rest
}: SkeletonProps) {
  return (
    <Region {...rest} label={label} delay={delay} className={className} style={style}>
      <span
        className={`kc-skeleton kc-skeleton--${shape}`}
        style={sizeStyle(width, height)}
        aria-hidden="true"
      />
    </Region>
  );
}

export interface SkeletonRowsProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  label: string;
  /** How many rows. */
  rows?: number;
  /** Put a circle (avatar) at the start of each row. */
  avatar?: boolean;
  delay?: number;
}

/** A stack of text rows shaped like a list or table body. */
export function SkeletonRows({
  label,
  rows = 4,
  avatar = false,
  delay,
  className,
  ...rest
}: SkeletonRowsProps) {
  return (
    <Region
      {...rest}
      label={label}
      delay={delay}
      className={["kc-skeleton-rows", className].filter(Boolean).join(" ")}
    >
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="kc-skeleton-row" aria-hidden="true">
          {avatar && <span className="kc-skeleton kc-skeleton--circle" />}
          <span
            className="kc-skeleton kc-skeleton--line"
            style={sizeStyle(i % 3 === 2 ? "70%" : undefined)}
          />
        </div>
      ))}
    </Region>
  );
}

export interface SkeletonCardsProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  label: string;
  /** How many cards. */
  cards?: number;
  delay?: number;
}

/** A grid of cards, each a block with two text lines under it. */
export function SkeletonCards({ label, cards = 3, delay, className, ...rest }: SkeletonCardsProps) {
  return (
    <Region
      {...rest}
      label={label}
      delay={delay}
      className={["kc-skeleton-cards", className].filter(Boolean).join(" ")}
    >
      {Array.from({ length: cards }, (_, i) => (
        <div key={i} className="kc-skeleton-card" aria-hidden="true">
          <span className="kc-skeleton kc-skeleton--block" style={sizeStyle(undefined, "6rem")} />
          <span className="kc-skeleton kc-skeleton--line" />
          <span className="kc-skeleton kc-skeleton--line" style={sizeStyle("60%")} />
        </div>
      ))}
    </Region>
  );
}

export interface SkeletonFormProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  label: string;
  /** How many fields: a short label bar over a taller input bar. */
  fields?: number;
  /** Add a small heading bar above the fields. */
  heading?: boolean;
  /** Add a button bar below the fields. */
  button?: boolean;
  delay?: number;
}

/** A card shaped like a form: one label bar and one input bar per field. */
export function SkeletonForm({
  label,
  fields = 3,
  heading = false,
  button = false,
  delay,
  className,
  ...rest
}: SkeletonFormProps) {
  return (
    <Region
      {...rest}
      label={label}
      delay={delay}
      className={["kc-skeleton-form", className].filter(Boolean).join(" ")}
    >
      {heading && (
        <span
          className="kc-skeleton kc-skeleton--line kc-skeleton-heading"
          style={sizeStyle("25%")}
          aria-hidden="true"
        />
      )}
      {Array.from({ length: fields }, (_, i) => (
        <div key={i} className="kc-skeleton-field" aria-hidden="true">
          <span className="kc-skeleton kc-skeleton--line" style={sizeStyle("30%")} />
          <span className="kc-skeleton kc-skeleton--block kc-skeleton-input" />
        </div>
      ))}
      {button && (
        <span className="kc-skeleton kc-skeleton--block kc-skeleton-button" aria-hidden="true" />
      )}
    </Region>
  );
}
