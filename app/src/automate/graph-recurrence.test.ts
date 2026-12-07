// @vitest-environment node
// A series master's occurrence dates from Graph's recurrence, for diary-sync files of /events.
import { expect, test } from "vitest";
import { occurrenceDates, occurrencesIn, readRecurrence, seriesZone, type GraphRecurrence } from "./graph-recurrence";

const rec = (pattern: Partial<GraphRecurrence["pattern"]>, range: Partial<GraphRecurrence["range"]> = {}): GraphRecurrence => ({
  pattern: { type: "daily", interval: 1, ...pattern } as GraphRecurrence["pattern"],
  range: { type: "noEnd", startDate: "2026-11-02", ...range } as GraphRecurrence["range"],
});

test("daily every 2 days, and a numbered range stops after its count", () => {
  expect(occurrenceDates(rec({ type: "daily", interval: 2 }), "2026-11-09")).toEqual(["2026-11-02", "2026-11-04", "2026-11-06", "2026-11-08"]);
  expect(occurrenceDates(rec({ type: "daily" }, { type: "numbered", numberOfOccurrences: 3 }), "2026-12-31")).toEqual(["2026-11-02", "2026-11-03", "2026-11-04"]);
});

test("weekly on Monday and Thursday every other week, ending on its end date", () => {
  const r = rec({ type: "weekly", interval: 2, daysOfWeek: ["monday", "thursday"], firstDayOfWeek: "sunday" }, { type: "endDate", endDate: "2026-11-30" });
  expect(occurrenceDates(r, "2026-12-31")).toEqual(["2026-11-02", "2026-11-05", "2026-11-16", "2026-11-19", "2026-11-30"]);
});

test("monthly on day 31 falls on a shorter month's last day; relative monthly on the last Friday and the second Tuesday", () => {
  expect(occurrenceDates(rec({ type: "absoluteMonthly", dayOfMonth: 31 }, { startDate: "2026-10-31" }), "2027-02-28")).toEqual(["2026-10-31", "2026-11-30", "2026-12-31", "2027-01-31", "2027-02-28"]);
  expect(occurrenceDates(rec({ type: "relativeMonthly", daysOfWeek: ["friday"], index: "last" }, { startDate: "2026-11-01" }), "2027-01-31")).toEqual(["2026-11-27", "2026-12-25", "2027-01-29"]);
  expect(occurrenceDates(rec({ type: "relativeMonthly", daysOfWeek: ["tuesday"], index: "second" }, { startDate: "2026-11-01" }), "2026-12-31")).toEqual(["2026-11-10", "2026-12-08"]);
});

test("yearly: absolute on 3 March, relative on the first Monday of September", () => {
  expect(occurrenceDates(rec({ type: "absoluteYearly", month: 3, dayOfMonth: 3 }, { startDate: "2026-03-03" }), "2028-12-31")).toEqual(["2026-03-03", "2027-03-03", "2028-03-03"]);
  expect(occurrenceDates(rec({ type: "relativeYearly", month: 9, daysOfWeek: ["monday"], index: "first" }, { startDate: "2026-01-01" }), "2027-12-31")).toEqual(["2026-09-07", "2027-09-06"]);
});

test("a weekly 09:00 London meeting keeps 09:00 across the October clock change, and only the window's occurrences are given", () => {
  const r = rec({ type: "weekly", daysOfWeek: ["monday"], firstDayOfWeek: "sunday" }, { startDate: "2026-10-12" });
  const first = { start: "2026-10-12T08:00:00.0000000", end: "2026-10-12T09:00:00.0000000", allDay: false }; // 09:00 BST
  expect(occurrencesIn(r, first, "Europe/London", "2026-10-19T00:00:00.000Z", "2026-11-03T00:00:00.000Z")).toEqual([
    { start: "2026-10-19T08:00:00.000Z", end: "2026-10-19T09:00:00.000Z" },
    { start: "2026-10-26T09:00:00.000Z", end: "2026-10-26T10:00:00.000Z" },
    { start: "2026-11-02T09:00:00.000Z", end: "2026-11-02T10:00:00.000Z" },
  ]);
});

test("an all-day series stays midnight to midnight", () => {
  const r = rec({ type: "weekly", daysOfWeek: ["friday"], firstDayOfWeek: "sunday" }, { startDate: "2026-11-06" });
  expect(occurrencesIn(r, { start: "2026-11-06T00:00:00.0000000", end: "2026-11-07T00:00:00.0000000", allDay: true }, "Europe/London", "2026-11-10T00:00:00.000Z", "2026-11-21T00:00:00.000Z"))
    .toEqual([{ start: "2026-11-13T00:00:00.000Z", end: "2026-11-14T00:00:00.000Z" }, { start: "2026-11-20T00:00:00.000Z", end: "2026-11-21T00:00:00.000Z" }]);
});

test("a series' zone is its own IANA name, else the office's; a missing recurrence says what to add", () => {
  expect(seriesZone(rec({}, { recurrenceTimeZone: "America/New_York" }), "Europe/London")).toBe("America/New_York");
  expect(seriesZone(rec({}, { recurrenceTimeZone: "GMT Standard Time" }), "Europe/London")).toBe("Europe/London");
  expect(readRecurrence(null)).toMatch(/Add recurrence to the \$select/);
  expect(readRecurrence({ pattern: { type: "hourly" }, range: { type: "noEnd", startDate: "2026-11-02" } })).toMatch(/can't read/);
});
