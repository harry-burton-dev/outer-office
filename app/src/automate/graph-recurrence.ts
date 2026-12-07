// The dates of a Graph series master's occurrences, from its recurrence (Graph's
// patternedRecurrence), for a diary-sync file of Graph's /events list, which
// gives each series once, not its occurrences. Pure.
// What it can't know: /events doesn't say which occurrences were moved or
// cancelled on their own, so those come out at the series' usual time.
import { addDays, formatTime, instantIn } from "@/domain/dates";

export interface GraphRecurrence {
  pattern: {
    type: "daily" | "weekly" | "absoluteMonthly" | "relativeMonthly" | "absoluteYearly" | "relativeYearly";
    interval: number;
    month?: number;
    dayOfMonth?: number;
    daysOfWeek?: readonly string[];
    firstDayOfWeek?: string;
    index?: "first" | "second" | "third" | "fourth" | "last";
  };
  range: { type: "endDate" | "noEnd" | "numbered"; startDate: string; endDate?: string; numberOfOccurrences?: number; recurrenceTimeZone?: string };
}

const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const INDEX = { first: 0, second: 1, third: 2, fourth: 3, last: -1 } as const;
const PATTERNS = new Set(["daily", "weekly", "absoluteMonthly", "relativeMonthly", "absoluteYearly", "relativeYearly"]);
const RANGES = new Set(["endDate", "noEnd", "numbered"]);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const weekday = (date: string): number => new Date(`${date}T00:00:00Z`).getUTCDay();
const daysInMonth = (year: number, month: number): number => new Date(Date.UTC(year, month, 0)).getUTCDate();
const ymd = (year: number, month: number, day: number): string => `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
const monthsBetween = (from: string, to: string): number => (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7));

/** A recurrence as Graph sent it, or why it can't be used. */
export function readRecurrence(value: unknown): GraphRecurrence | string {
  const r = value as Partial<GraphRecurrence> | null;
  if (!r || typeof r !== "object" || !r.pattern || !r.range) return "a recurring series has no recurrence. Add recurrence to the $select in the flow's URL";
  if (!PATTERNS.has(r.pattern.type) || !RANGES.has(r.range.type) || !DATE.test(r.range.startDate ?? "")) return "a recurring series has a recurrence the app can't read";
  return r as GraphRecurrence;
}

/** True when `date` is one the pattern falls on, ignoring the range. */
function onPattern(p: GraphRecurrence["pattern"], start: string, date: string): boolean {
  const interval = Math.max(1, p.interval || 1);
  const days = (p.daysOfWeek ?? []).map((d) => DAYS.indexOf(d.toLowerCase())).filter((d) => d >= 0);
  const [year, month, day] = [Number(date.slice(0, 4)), Number(date.slice(5, 7)), Number(date.slice(8, 10))];
  /** The day of the month `dayOfMonth` falls on, or the month's last day when it is shorter (as Outlook does). */
  const absolute = () => day === Math.min(p.dayOfMonth ?? 1, daysInMonth(year, month));
  /** Whether date is the index-th (or last) day in its month that falls on any of the pattern's weekdays ("the first weekday"). */
  const relative = () => {
    if (!days.includes(weekday(date))) return false;
    const matching: number[] = [];
    for (let d = 1; d <= daysInMonth(year, month); d++) if (days.includes(weekday(ymd(year, month, d)))) matching.push(d);
    const which = INDEX[p.index ?? "first"];
    return (which === -1 ? matching[matching.length - 1] : matching[which]) === day;
  };
  switch (p.type) {
    case "daily":
      return Math.round((Date.parse(date) - Date.parse(start)) / 86_400_000) % interval === 0;
    case "weekly": {
      if (!days.includes(weekday(date))) return false;
      const first = DAYS.indexOf((p.firstDayOfWeek ?? "sunday").toLowerCase());
      const weekOf = (d: string) => Date.parse(addDays(d, -((weekday(d) - first + 7) % 7)));
      return Math.round((weekOf(date) - weekOf(start)) / (7 * 86_400_000)) % interval === 0;
    }
    case "absoluteMonthly":
      return monthsBetween(start, date) % interval === 0 && absolute();
    case "relativeMonthly":
      return monthsBetween(start, date) % interval === 0 && relative();
    case "absoluteYearly":
      return month === p.month && (year - Number(start.slice(0, 4))) % interval === 0 && absolute();
    case "relativeYearly":
      return month === p.month && (year - Number(start.slice(0, 4))) % interval === 0 && relative();
  }
}

/**
 * The start dates (YYYY-MM-DD, in the series' zone) of a series' occurrences from `firstDate` to `lastDate`.
 * A numbered range is counted from its start, so it stops where Outlook's does; other ranges start at `firstDate`.
 */
export function occurrenceDates(recurrence: GraphRecurrence, lastDate: string, firstDate = recurrence.range.startDate): string[] {
  const { pattern, range } = recurrence;
  const end = range.type === "endDate" && range.endDate && range.endDate < lastDate ? range.endDate : lastDate;
  const numbered = range.type === "numbered";
  const limit = numbered ? range.numberOfOccurrences ?? 0 : Infinity;
  const begin = !numbered && firstDate > range.startDate ? firstDate : range.startDate;
  const dates: string[] = [];
  for (let date = begin, counted = 0; date <= end && counted < limit; date = addDays(date, 1)) {
    if (!onPattern(pattern, range.startDate, date)) continue;
    counted++;
    if (date >= firstDate) dates.push(date);
  }
  return dates;
}

/** The zone a series' wall-clock times are in: its own, when it is a name the browser knows, else the office's. */
export function seriesZone(recurrence: GraphRecurrence, officeZone: string): string {
  const named = recurrence.range.recurrenceTimeZone;
  if (!named) return officeZone;
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: named });
    return named;
  } catch {
    return officeZone; // A Windows name, such as "GMT Standard Time".
  }
}

/**
 * Each occurrence's start and end that overlaps [windowStart, windowEnd): ISO UTC for a timed series,
 * keeping its wall-clock time across clock changes; midnight-to-midnight dates for an all-day one.
 */
export function occurrencesIn(
  recurrence: GraphRecurrence, first: { start: string; end: string; allDay: boolean }, zone: string, windowStart: string, windowEnd: string,
): { start: string; end: string }[] {
  const utc = (value: string) => Date.parse(/(Z|[+-]\d{2}:\d{2})$/i.test(value) ? value : `${value}Z`);
  const firstStart = utc(first.start);
  const length = utc(first.end) - firstStart;
  const time = first.allDay ? "00:00" : formatTime(new Date(firstStart).toISOString(), zone);
  const startOf = (date: string) => (first.allDay ? Date.parse(`${date}T00:00:00Z`) : Date.parse(instantIn(date, time, zone)));
  const lastDate = addDays(windowEnd.slice(0, 10), 1);
  // A day either side of the window, for zones and for a meeting that started the day before.
  const firstDate = addDays(new Date(Date.parse(windowStart) - Math.max(length, 0)).toISOString().slice(0, 10), -1);
  return occurrenceDates(recurrence, lastDate, firstDate)
    .map((date) => startOf(date))
    .filter((start) => start < Date.parse(windowEnd) && start + Math.max(length, 1) > Date.parse(windowStart))
    .map((start) => ({ start: new Date(start).toISOString(), end: new Date(start + length).toISOString() }));
}

