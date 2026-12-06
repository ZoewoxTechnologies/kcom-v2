import type { HTMLAttributes } from "react";
import { useDelayedVisible } from "./useDelayedVisible";

export interface SpinnerProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  /** Announced to screen readers and shown beside the ring, e.g. "Loading devices". */
  label: string;
  /** Show the label as text beside the ring. Otherwise it is read aloud only. */
  showLabel?: boolean;
  /** Milliseconds to stay hidden so fast loads never flash. */
  delay?: number;
}

/** A small loading ring for inline areas. Renders nothing for the first `delay` ms (300 by default).
    Import "@kcom/ui/loading.css" and "@kcom/ui/a11y.css". */
export function Spinner({ label, showLabel = false, delay, className, ...rest }: SpinnerProps) {
  const visible = useDelayedVisible(delay);
  if (!visible) return null;
  return (
    <div
      {...rest}
      role="status"
      className={["kc-spinner-wrap", className].filter(Boolean).join(" ")}
    >
      <span className="kc-spinner" aria-hidden="true" />
      <span className={showLabel ? undefined : "kc-visually-hidden"}>{label}</span>
    </div>
  );
}
