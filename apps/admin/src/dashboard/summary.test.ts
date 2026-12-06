import { describe, expect, it } from "vitest";
import type { CapsuleSummary } from "../capsules/api";
import { activityWhen, comingUp, draftsOf, greeting } from "./summary";

const cap = (id: string, status: CapsuleSummary["status"], publishAt: string): CapsuleSummary => ({
  id,
  title: id,
  slug: id,
  status,
  seriesId: null,
  partNumber: null,
  publishAt,
});
// 23:30 on 19 Nov in Lagos.
const NOW = new Date("2026-11-19T22:30:00Z");

describe("comingUp", () => {
  it("lists today and three more Lagos days, matching capsules by Lagos day", () => {
    const rows = comingUp(
      [
        cap("a", "published", "2026-11-18T23:00:00Z"),
        cap("b", "scheduled", "2026-11-20T23:00:00Z"),
      ],
      NOW,
    );
    expect(rows.map((r) => r.day)).toEqual([
      "2026-11-19",
      "2026-11-20",
      "2026-11-21",
      "2026-11-22",
    ]);
    expect(rows.map((r) => r.capsule?.id ?? null)).toEqual(["a", null, "b", null]);
  });
});

describe("draftsOf", () => {
  it("keeps drafts only, newest first", () => {
    const list = [
      cap("late", "draft", "2026-12-01T00:00:00Z"),
      cap("done", "published", "2026-11-01T00:00:00Z"),
      cap("soon", "draft", "2026-11-20T00:00:00Z"),
    ];
    expect(draftsOf(list).map((c) => c.id)).toEqual(["late", "soon"]);
  });
});

describe("draftsOf ties", () => {
  it("orders drafts with the same publish date by id", () => {
    const list = [
      cap("b", "draft", "2026-11-20T00:00:00Z"),
      cap("a", "draft", "2026-11-20T00:00:00Z"),
    ];
    expect(draftsOf(list).map((c) => c.id)).toEqual(["a", "b"]);
  });
});

describe("greeting", () => {
  it("follows the viewer's local hour", () => {
    // Local-time dates, so these hold in any time zone.
    expect(greeting(new Date(2026, 10, 19, 6, 0))).toBe("Good morning");
    expect(greeting(new Date(2026, 10, 19, 11, 59))).toBe("Good morning");
    expect(greeting(new Date(2026, 10, 19, 12, 0))).toBe("Good afternoon");
    expect(greeting(new Date(2026, 10, 19, 18, 0))).toBe("Good evening");
    expect(greeting(new Date(2026, 10, 19, 23, 30))).toBe("Good evening");
    expect(greeting(new Date(2026, 10, 20, 0, 30))).toBe("Good morning");
  });

  it("greets a viewer in Ontario for their evening, not Lagos's early morning", () => {
    const tz = process.env.TZ;
    process.env.TZ = "America/Toronto";
    try {
      // 21:33 in Toronto is 03:33 in Lagos.
      expect(greeting(new Date("2026-12-06T02:33:00Z"))).toBe("Good evening");
    } finally {
      if (tz === undefined) delete process.env.TZ;
      else process.env.TZ = tz;
    }
  });
});

describe("activityWhen", () => {
  const now = new Date("2026-11-19T10:00:00Z");
  it("shows the viewer's time today, Yesterday, then the date", () => {
    expect(activityWhen("2026-11-19T08:12:00Z", now, "Africa/Lagos")).toBe("09:12");
    expect(activityWhen("2026-11-18T09:00:00Z", now, "Africa/Lagos")).toBe("Yesterday");
    expect(activityWhen("2026-11-12T09:00:00Z", now, "Africa/Lagos")).toBe("12 Nov");
  });
  it("judges today by the viewer's zone", () => {
    expect(activityWhen("2026-11-19T08:12:00Z", now, "America/Toronto")).toBe("03:12");
    expect(activityWhen("2026-11-19T04:00:00Z", now, "America/Toronto")).toBe("Yesterday");
  });
});
