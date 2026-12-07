// @vitest-environment node
// A real calendarView file names calendarView in @odata.context; paged, it still gets OUT-92's first-page handling.
import { expect, test } from "vitest";
import { readGraphCalendar } from "./graph-calendar";
import { graphResponse } from "./testing/graph-file";

test("a paged calendarView file with Graph's context is still read as its first page, not refused as an events list", () => {
  const raw = graphResponse();
  const value = [...(raw.value as { start: { dateTime: string } }[])].sort((a, b) => a.start.dateTime.localeCompare(b.start.dateTime));
  const file = {
    "@odata.context": "https://graph.microsoft.com/v1.0/$metadata#users('principal.a%40example.invalid')/calendar/calendarView(id,iCalUId,type,start,end)",
    value,
    "@odata.nextLink": "https://graph.microsoft.com/v1.0/users/principal.a@example.invalid/calendar/calendarView?startDateTime=2026-10-12&endDateTime=2026-12-18&$top=999&$skip=999",
  };
  const read = readGraphCalendar(file, "PRINCIPAL-A", "20261019T090000Z.json", "Europe/London");
  if (!read.ok) throw new Error(read.reason);
  expect(read.note).toContain(`first ${value.length} events`);
});
