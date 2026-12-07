// @vitest-environment node
// Every other week on Sunday and Monday: which Sunday belongs to which week depends on firstDayOfWeek.
import { expect, test } from "vitest";
import { occurrenceDates, type GraphRecurrence } from "./graph-recurrence";

test("weekly every 2 weeks on Sunday and Monday, weeks starting Monday, keeps each week's Sunday with its Monday", () => {
  const r: GraphRecurrence = {
    pattern: { type: "weekly", interval: 2, daysOfWeek: ["sunday", "monday"], firstDayOfWeek: "monday" },
    range: { type: "noEnd", startDate: "2026-11-02" },
  };
  expect(occurrenceDates(r, "2026-11-22")).toEqual(["2026-11-02", "2026-11-08", "2026-11-16", "2026-11-22"]);
});
