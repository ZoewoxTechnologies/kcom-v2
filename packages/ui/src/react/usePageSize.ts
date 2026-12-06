import { useCallback, useState } from "react";

export const PAGE_SIZE_OPTIONS = [10, 20, 50, 100] as const;
export const DEFAULT_PAGE_SIZE = 20;

const key = (tableId: string) => `kc:page-size:${tableId}`;

/** The stored size when it is one of the allowed options, else the default. */
export function readPageSize(tableId: string, fallback = DEFAULT_PAGE_SIZE): number {
  try {
    const n = Number(globalThis.localStorage?.getItem(key(tableId)));
    return (PAGE_SIZE_OPTIONS as readonly number[]).includes(n) ? n : fallback;
  } catch {
    return fallback;
  }
}

/** Rows per page for one table, remembered in localStorage under `tableId`. */
export function usePageSize(tableId: string, fallback = DEFAULT_PAGE_SIZE) {
  const [pageSize, set] = useState(() => readPageSize(tableId, fallback));
  const setPageSize = useCallback(
    (size: number) => {
      set(size);
      try {
        globalThis.localStorage?.setItem(key(tableId), String(size));
      } catch {
        // Storage blocked: the choice lasts until the page closes.
      }
    },
    [tableId],
  );
  return [pageSize, setPageSize] as const;
}
