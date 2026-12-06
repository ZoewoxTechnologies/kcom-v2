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

/** A small loading ring for inline areas. Mounts an empty status region at once and shows the ring and label after `delay` ms (300 by default).
    Import "@kcom/ui/loading.css" and "@kcom/ui/a11y.css". */
export function Spinner({ label, showLabel = false, delay, className, ...rest }: SpinnerProps) {
  const visible = useDelayedVisible(delay);
  return (
    <div
      {...rest}
      role="status"
      className={visible ? ["kc-spinner-wrap", className].filter(Boolean).join(" ") : undefined}
    >
      {visible && (
        <>
          <span className="kc-spinner" aria-hidden="true" />
          <span className={showLabel ? undefined : "kc-visually-hidden"}>{label}</span>
        </>
      )}
    </div>
  );
}
