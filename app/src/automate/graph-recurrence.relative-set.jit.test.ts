// @vitest-environment node
// Outlook's "first weekday" / "last weekday" of a month: a relative pattern over several days
// is one occurrence a month, the index-th of any of those days, not one per matching day.
import { expect, test } from "vitest";
import { occurrenceDates, type GraphRecurrence } from "./graph-recurrence";

const WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday"];
const rec = (index: "first" | "last"): GraphRecurrence => ({
  pattern: { type: "relativeMonthly", interval: 1, daysOfWeek: WEEKDAYS, index, firstDayOfWeek: "sunday" },
  range: { type: "noEnd", startDate: "2026-11-01" },
});

test("relative monthly on the first weekday, and on the last weekday, falls once a month", () => {
  expect(occurrenceDates(rec("first"), "2027-01-31")).toEqual(["2026-11-02", "2026-12-01", "2027-01-01"]);
  expect(occurrenceDates(rec("last"), "2027-01-31")).toEqual(["2026-11-30", "2026-12-31", "2027-01-29"]);
});
