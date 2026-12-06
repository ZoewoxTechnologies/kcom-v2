import { describe, expect, it } from "vitest";
import {
  formatClock,
  formatDate,
  formatRelativeDay,
  formatScheduleTime,
  formatShortDate,
  formatShortDateYear,
  zoneAbbreviation,
} from "./friendly-date";

const TORONTO = "America/Toronto";
const LAGOS = "Africa/Lagos";
const TALLINN = "Europe/Tallinn";

describe("plain dates in a zone", () => {
  const at = "2026-11-12T08:12:00Z";
  it("formats clock and dates in the given zone", () => {
    expect(formatClock(at, { timeZone: LAGOS })).toBe("09:12");
    expect(formatClock(at, { timeZone: TORONTO })).toBe("03:12");
    expect(formatShortDate(at, { timeZone: LAGOS })).toBe("12 Nov");
    expect(formatDate(at, { timeZone: LAGOS })).toBe("12 Nov 2026");
    expect(formatDate(at, { timeZone: LAGOS, time: true })).toBe("12 Nov 2026, 09:12");
  });
  it("adds a 2-digit year", () => {
    expect(formatShortDateYear("2023-03-22T09:12:00Z", { timeZone: LAGOS })).toBe("22 Mar '23");
    expect(formatShortDateYear("2023-12-31T23:30:00Z", { timeZone: LAGOS })).toBe("1 Jan '24");
  });
  it("rolls the day by zone", () => {
    const late = "2026-11-13T03:00:00Z";
    expect(formatShortDate(late, { timeZone: LAGOS })).toBe("13 Nov");
    expect(formatShortDate(late, { timeZone: TORONTO })).toBe("12 Nov");
  });
});

describe("formatRelativeDay", () => {
  const now = new Date("2026-11-13T15:00:00Z"); // 10:00 Toronto, 16:00 Lagos
  it("shows the time for the viewer's today", () => {
    expect(formatRelativeDay("2026-11-13T06:00:00Z", { now, timeZone: TORONTO })).toBe("01:00");
  });
  it("judges yesterday by the viewer's day, not Lagos", () => {
    // 04:00Z is 23:00 on the 12th in Toronto but 05:00 on the 13th in Lagos.
    const at = "2026-11-13T04:00:00Z";
    expect(formatRelativeDay(at, { now, timeZone: TORONTO })).toBe("Yesterday");
    expect(formatRelativeDay(at, { now, timeZone: LAGOS })).toBe("05:00");
  });
  it("falls back to the date, across a month boundary", () => {
    const march1 = new Date("2026-03-01T12:00:00Z");
    expect(formatRelativeDay("2026-02-28T12:00:00Z", { now: march1, timeZone: LAGOS })).toBe(
      "Yesterday",
    );
    expect(formatRelativeDay("2026-02-27T12:00:00Z", { now: march1, timeZone: LAGOS })).toBe(
      "27 Feb",
    );
  });
});

describe("formatScheduleTime", () => {
  it("shows Lagos then the viewer's zone in winter (EST)", () => {
    expect(formatScheduleTime("2026-12-11T23:00:00Z", { timeZone: TORONTO })).toBe(
      "Sat 12 Dec, 00:00 WAT (Fri 18:00 EST)",
    );
  });
  it("follows the DST change (EDT)", () => {
    expect(formatScheduleTime("2026-03-09T23:00:00Z", { timeZone: TORONTO })).toBe(
      "Tue 10 Mar, 00:00 WAT (Mon 19:00 EDT)",
    );
  });
  it("omits the bracket for Lagos viewers", () => {
    expect(formatScheduleTime("2026-12-11T23:00:00Z", { timeZone: LAGOS })).toBe(
      "Sat 12 Dec, 00:00 WAT",
    );
  });
  it("uses an offset name where there is no abbreviation", () => {
    expect(formatScheduleTime("2026-12-11T23:00:00Z", { timeZone: TALLINN })).toBe(
      "Sat 12 Dec, 00:00 WAT (Sat 01:00 GMT+2)",
    );
  });
  it("omits the bracket when another zone shares Lagos's offset", () => {
    // Europe/Paris is UTC+1 in winter, same as Lagos.
    expect(formatScheduleTime("2026-12-11T23:00:00Z", { timeZone: "Europe/Paris" })).toBe(
      "Sat 12 Dec, 00:00 WAT",
    );
  });
  it("names zones", () => {
    expect(zoneAbbreviation("2026-07-01T00:00:00Z", TORONTO)).toBe("EDT");
    expect(zoneAbbreviation("2026-07-01T00:00:00Z", LAGOS)).toBe("WAT");
  });
});
