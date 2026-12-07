// @vitest-environment node
// An all-day series from /events is keyed as calendarView keys the same series' occurrences.
import { expect, test } from "vitest";
import { parseAutomate } from "@/import/parse-automate";
import type { ImportedEvent } from "@/import/types";
import { readGraphCalendar } from "./graph-calendar";

const SERIES = "040000008200E00074C5B7101A82E00800000000D0E1C4B2F25ADB01000000000000000010000000A1B2C3D4E5F60718293A4B5C6D7E8F90";
const MASK = { timeZone: "Europe/London", privatePolicy: "mask" } as const;
const NAME = "20261019T090000Z.json";
const base = { showAs: "free", sensitivity: "normal", isAllDay: true, isCancelled: false, lastModifiedDateTime: "2026-09-01T09:00:00Z", subject: "WFH" };
const at = (dateTime: string) => ({ dateTime, timeZone: "UTC" });
const nextDay = (date: string) => new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

test("a weekly all-day Friday series gives the same days and keys as calendarView", () => {
  const master = {
    ...base, id: "AAMk-wfh", iCalUId: SERIES, type: "seriesMaster",
    start: at("2026-09-04T00:00:00.0000000"), end: at("2026-09-05T00:00:00.0000000"),
    recurrence: { pattern: { type: "weekly", interval: 1, daysOfWeek: ["friday"], firstDayOfWeek: "sunday" }, range: { type: "noEnd", startDate: "2026-09-04", recurrenceTimeZone: "GMT Standard Time" } },
  };
  const fridays: string[] = [];
  for (let d = "2026-10-16"; d < "2026-12-18"; d = nextDay(nextDay(nextDay(nextDay(nextDay(nextDay(nextDay(d)))))))) fridays.push(d);
  const occurrence = (date: string) => {
    const [y, m, day] = date.split("-").map(Number) as [number, number, number];
    const hex = (n: number, w: number) => n.toString(16).toUpperCase().padStart(w, "0");
    return {
      ...base, id: `occ-${date}`, iCalUId: `${SERIES.slice(0, 32)}${hex(y, 4)}${hex(m, 2)}${hex(day, 2)}${SERIES.slice(40)}`,
      type: "occurrence", seriesMasterId: "AAMk-wfh", originalStart: `${date}T00:00:00Z`,
      start: at(`${date}T00:00:00.0000000`), end: at(`${nextDay(date)}T00:00:00.0000000`),
    };
  };
  const list = { "@odata.context": "https://graph.microsoft.com/v1.0/$metadata#users('a')/calendar/events", value: [master] };
  const view = { "@odata.context": "https://graph.microsoft.com/v1.0/$metadata#users('a')/calendar/calendarView", value: fridays.map(occurrence) };
  const fromList = readGraphCalendar(list, "PRINCIPAL-A", NAME, "Europe/London");
  const fromView = readGraphCalendar(view, "PRINCIPAL-A", NAME, "Europe/London");
  if (!fromList.ok) throw new Error(fromList.reason);
  if (!fromView.ok) throw new Error(fromView.reason);
  const keyed = ({ uid, recurrenceId, start, end, allDay, kind, seriesId }: ImportedEvent) => ({ uid, recurrenceId, start, end, allDay, kind, seriesId });
  const listed = parseAutomate(fromList.payload, MASK);
  expect(listed.warnings).toEqual([]);
  expect(listed.events.map(keyed)).toEqual(parseAutomate(fromView.payload, MASK).events.map(keyed));
  expect(listed.events).toHaveLength(fridays.length);
});
