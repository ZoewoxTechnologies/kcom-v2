import { formatRelativeDay } from "@kcom/ui";
import type { CapsuleSummary } from "../capsules/api";
import { addDays, lagosDay } from "../capsules/days";
import type { DayKey } from "../capsules/days";
import { COMING_UP_DAYS } from "./api";

export interface ComingUpDay {
  day: DayKey;
  capsule: CapsuleSummary | null;
}

/** Today and the next three Lagos days, each with its capsule (if any). */
export function comingUp(
  capsules: CapsuleSummary[],
  now = new Date(),
  days = COMING_UP_DAYS,
): ComingUpDay[] {
  const today = lagosDay(now);
  return Array.from({ length: days }, (_, i) => {
    const day = addDays(today, i);
    return { day, capsule: capsules.find((c) => lagosDay(c.publishAt) === day) ?? null };
  });
}

/** Drafts, newest publish date first; drafts sharing a date are ordered by id. */
export const draftsOf = (capsules: CapsuleSummary[]) =>
  capsules
    .filter((c) => c.status === "draft")
    .sort((a, b) => b.publishAt.localeCompare(a.publishAt) || a.id.localeCompare(b.id));

/** "Good morning", "Good afternoon" or "Good evening" by the viewer's own local hour,
    so someone abroad is greeted for their time of day, not Lagos's. */
export function greeting(now = new Date()): string {
  const hour = now.getHours();
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

/** "09:12" for today, "Yesterday", otherwise "12 Nov" — the viewer's own days. */
export function activityWhen(at: string, now = new Date(), timeZone?: string): string {
  return formatRelativeDay(at, { now, timeZone });
}
