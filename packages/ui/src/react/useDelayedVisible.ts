import { useEffect, useState } from "react";

/** Default wait before a loading indicator shows, so loads that finish quickly never flash one. */
export const LOADING_DELAY_MS = 300;

/** True once `delay` ms have passed since mount. Mount the indicator only while loading. */
export function useDelayedVisible(delay: number = LOADING_DELAY_MS): boolean {
  const [visible, setVisible] = useState(delay <= 0);
  useEffect(() => {
    if (delay <= 0) return;
    const timer = setTimeout(() => setVisible(true), delay);
    return () => clearTimeout(timer);
  }, [delay]);
  return visible;
}
