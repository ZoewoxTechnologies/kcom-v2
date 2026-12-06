import { apiFetch, apiJson } from "../api/client";

export type SubscriberStatus = "pending" | "confirmed" | "unsubscribed";
export type SubscriberSortKey = "name" | "email" | "status" | "joined";

export interface SubscriberRecord {
  id: string;
  name: string | null;
  email: string;
  status: SubscriberStatus;
  subscribedAt: string;
}

export interface SubscriberFilters {
  q: string;
  status: SubscriberStatus | "";
}

export interface SubscriberPage {
  items: SubscriberRecord[];
  total: number;
  counts: Record<SubscriberStatus, number>;
}

const filterParams = ({ q, status }: SubscriberFilters) => {
  const params = new URLSearchParams();
  if (q.trim()) params.set("q", q.trim());
  if (status) params.set("status", status);
  return params;
};

export function listSubscribers(
  filters: SubscriberFilters,
  page: number,
  pageSize: number,
  sort: { key: SubscriberSortKey; direction: "asc" | "desc" },
  signal?: AbortSignal,
) {
  const params = filterParams(filters);
  params.set("limit", String(pageSize));
  params.set("offset", String((page - 1) * pageSize));
  params.set("sort", sort.key);
  params.set("dir", sort.direction);
  return apiJson<SubscriberPage>(`/admin/subscribers?${params}`, { signal });
}

/** Downloads the CSV for the current filters through the browser's save flow. */
export async function exportSubscribers(filters: SubscriberFilters): Promise<void> {
  const res = await apiFetch(`/admin/subscribers/export.csv?${filterParams(filters)}`);
  if (!res.ok) throw new Error("export failed");
  const url = URL.createObjectURL(await res.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = "subscribers.csv";
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** Unsubscribes the given subscribers (the same effect as the public unsubscribe link). */
export function unsubscribeSubscribers(ids: string[]) {
  return apiJson<{ unsubscribed: number }>("/admin/subscribers/unsubscribe", {
    method: "POST",
    body: JSON.stringify({ ids }),
  });
}

/** Permanently deletes the given subscribers. */
export function deleteSubscribers(ids: string[]) {
  return apiJson<{ deleted: number }>("/admin/subscribers", {
    method: "DELETE",
    body: JSON.stringify({ ids }),
  });
}
