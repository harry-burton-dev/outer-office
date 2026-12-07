// @vitest-environment node
// A long-running series, such as a yearly birthday Outlook made decades ago, still has its occurrence in today's window.
import { expect, test } from "vitest";
import { occurrencesIn, type GraphRecurrence } from "./graph-recurrence";

test("a yearly all-day series that began in 1980 still gives this year's occurrence in the window", () => {
  const r: GraphRecurrence = {
    pattern: { type: "absoluteYearly", interval: 1, month: 11, dayOfMonth: 20 },
    range: { type: "noEnd", startDate: "1980-11-20" },
  };
  const first = { start: "1980-11-20T00:00:00.0000000", end: "1980-11-21T00:00:00.0000000", allDay: true };
  expect(occurrencesIn(r, first, "Europe/London", "2026-10-12T00:00:00.000Z", "2026-12-18T00:00:00.000Z"))
    .toEqual([{ start: "2026-11-20T00:00:00.000Z", end: "2026-11-21T00:00:00.000Z" }]);
});
