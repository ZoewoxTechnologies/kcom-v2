/**
 * Friendly date formatting for the admin. Personal timestamps (activity, inbox,
 * subscribers) read in the viewer's own zone; schedule times read in Lagos first,
 * with the viewer's zone in brackets when it differs.
 */
import { DEFAULT_TIME_ZONE, toZoneParts, zoneDateKey, zoneLabel } from "./timezone";

type Input = Date | string | number;

export interface ZoneOptions {
  /** IANA zone; defaults to the viewer's browser zone. */
  timeZone?: string;
}

export interface RelativeOptions extends ZoneOptions {
  now?: Date;
}

const toDate = (d: Input) => (d instanceof Date ? d : new Date(d));

/** The viewer's browser time zone. */
export function viewerTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

const fmt = (date: Date, timeZone: string, opts: Intl.DateTimeFormatOptions, locale = "en-GB") =>
  new Intl.DateTimeFormat(locale, { timeZone, ...opts }).format(date);

/** "09:12" (24-hour). */
export function formatClock(d: Input, { timeZone = viewerTimeZone() }: ZoneOptions = {}): string {
  return fmt(toDate(d), timeZone, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
}

/** "12 Nov". */
export function formatShortDate(
  d: Input,
  { timeZone = viewerTimeZone() }: ZoneOptions = {},
): string {
  return fmt(toDate(d), timeZone, { day: "numeric", month: "short" });
}

/** "12 Nov '26". */
export function formatShortDateYear(
  d: Input,
  { timeZone = viewerTimeZone() }: ZoneOptions = {},
): string {
  const date = toDate(d);
  const year = fmt(date, timeZone, { year: "2-digit" });
  return `${formatShortDate(date, { timeZone })} '${year}`;
}

/** "12 Nov 2026", or "12 Nov 2026, 09:12" with `time`. */
export function formatDate(
  d: Input,
  { timeZone = viewerTimeZone(), time = false }: ZoneOptions & { time?: boolean } = {},
): string {
  const date = toDate(d);
  const day = fmt(date, timeZone, { day: "numeric", month: "short", year: "numeric" });
  return time ? `${day}, ${formatClock(date, { timeZone })}` : day;
}

/** "09:12" if today, "Yesterday", otherwise "12 Nov" — days judged in the given zone. */
export function formatRelativeDay(
  d: Input,
  { timeZone = viewerTimeZone(), now = new Date() }: RelativeOptions = {},
): string {
  const date = toDate(d);
  const day = zoneDateKey(date, timeZone);
  if (day === zoneDateKey(now, timeZone)) return formatClock(date, { timeZone });
  const p = toZoneParts(now, timeZone);
  const yesterday = new Date(Date.UTC(p.year, p.month - 1, p.day - 1)).toISOString().slice(0, 10);
  return day === yesterday ? "Yesterday" : formatShortDate(date, { timeZone });
}

/** Short zone name for the instant: "EST", "WAT", "GMT+3". */
export function zoneAbbreviation(d: Input, timeZone: string): string {
  if (timeZone === DEFAULT_TIME_ZONE) return zoneLabel(timeZone);
  const part = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "short" })
    .formatToParts(toDate(d))
    .find((p) => p.type === "timeZoneName");
  return part?.value ?? zoneLabel(timeZone);
}

function offsetMinutes(date: Date, timeZone: string): number {
  const p = toZoneParts(date, timeZone);
  const wall = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  return Math.round((wall - date.getTime()) / 60000);
}

/**
 * "Fri 12 Dec, 00:00 WAT (Thu 18:00 EST)": Lagos time, then the viewer's.
 * The bracket is left off when the viewer's offset equals Lagos at that instant.
 */
export function formatScheduleTime(
  d: Input,
  { timeZone = viewerTimeZone() }: ZoneOptions = {},
): string {
  const date = toDate(d);
  const lagos = `${fmt(date, DEFAULT_TIME_ZONE, { weekday: "short", day: "numeric", month: "short" }).replace(",", "")}, ${formatClock(date, { timeZone: DEFAULT_TIME_ZONE })} ${zoneLabel(DEFAULT_TIME_ZONE)}`;
  if (offsetMinutes(date, timeZone) === offsetMinutes(date, DEFAULT_TIME_ZONE)) return lagos;
  const weekday = fmt(date, timeZone, { weekday: "short" });
  return `${lagos} (${weekday} ${formatClock(date, { timeZone })} ${zoneAbbreviation(date, timeZone)})`;
}
