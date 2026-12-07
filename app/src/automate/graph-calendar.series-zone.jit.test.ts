// @vitest-environment node
// A series in its own IANA zone keeps its wall-clock time across that zone's clock change, not the office's.
import { expect, test } from "vitest";
import { readGraphCalendar } from "./graph-calendar";

const at = (dateTime: string) => ({ dateTime, timeZone: "UTC" });
const SERIES = "040000008200E00074C5B7101A82E00800000000D0E1C4B2F25ADB01000000000000000010000000A1B2C3D4E5F60718293A4B5C6D7E8F90";

test("a 09:00 New York weekly series moves from 13:00Z to 14:00Z on New York's change (1 Nov), not London's (25 Oct)", () => {
  const master = {
    id: "AAMk-ny", iCalUId: SERIES, type: "seriesMaster", showAs: "busy", sensitivity: "normal", isAllDay: false, isCancelled: false,
    lastModifiedDateTime: "2026-09-01T09:00:00Z", subject: "NY call",
    start: at("2026-09-07T13:00:00.0000000"), end: at("2026-09-07T14:00:00.0000000"),
    recurrence: {
      pattern: { type: "weekly", interval: 1, daysOfWeek: ["monday"], firstDayOfWeek: "sunday" },
      range: { type: "noEnd", startDate: "2026-09-07", recurrenceTimeZone: "America/New_York" },
    },
  };
  const file = { "@odata.context": "https://graph.microsoft.com/v1.0/$metadata#users('a')/calendar/events", value: [master] };
  const read = readGraphCalendar(file, "PRINCIPAL-A", "20261019T090000Z.json", "Europe/London");
  if (!read.ok) throw new Error(read.reason);
  expect(read.payload.events.slice(0, 4).map((e) => e.start)).toEqual([
    "2026-10-12T13:00:00.000Z", "2026-10-19T13:00:00.000Z", "2026-10-26T13:00:00.000Z", "2026-11-02T14:00:00.000Z",
  ]);
});
