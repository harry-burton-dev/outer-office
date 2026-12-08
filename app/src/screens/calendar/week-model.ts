// What the Timeline and Triage views read from a week of diary entries: the days,
// the rows each day needs so nothing overlaps, the hours to show, each day's free
// time, and the clashing meetings grouped into conflicts with their overlap maths.
import { dateIn, formatTime } from "@/domain/dates";
import { viewRange } from "@/calendar/diary-calendar";

export interface WeekEntry {
  id: string;
  start: string;
  end: string;
  allDay: boolean;
  /** Whether it is in an unquiet clash (EventFace.clash). */
  clash: boolean;
}

const DAY_MS = 86_400_000;
const ms = Date.parse;
const minuteOf = (clock: string): number => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5));
const clockOf = (minutes: number): string => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
const byStart = <T extends WeekEntry>(a: T, b: T) => a.start.localeCompare(b.start) || b.end.localeCompare(a.end) || a.id.localeCompare(b.id);
const overlaps = (a: WeekEntry, b: WeekEntry) => ms(a.start) < ms(b.end) && ms(b.start) < ms(a.end);

/** Monday to Sunday of the week holding `date`, as YYYY-MM-DD. */
export function weekDays(date: string): string[] {
  const { first } = viewRange("week", date);
  return Array.from({ length: 7 }, (_, i) => new Date(ms(`${first}T00:00:00Z`) + i * DAY_MS).toISOString().slice(0, 10));
}

/** The timed entries starting on `day` in the zone, by start. */
export const timedOn = <T extends WeekEntry>(entries: readonly T[], day: string, zone: string): T[] =>
  entries.filter((e) => !e.allDay && e.start && e.end && dateIn(e.start, zone) === day).sort(byStart);

/**
 * Rows for one day, each entry in the first row it fits without overlapping:
 * Wednesday at 09:30 with three meetings needs three rows. `reach` is the instant
 * (ms) an entry's label runs to, when it runs past its end.
 */
export function packRows<T extends WeekEntry>(day: readonly T[], reach: (e: T) => number = (e) => ms(e.end)): T[][] {
  const rows: T[][] = [];
  for (const e of [...day].sort(byStart)) {
    const row = rows.find((r) => Math.max(reach(r[r.length - 1]), ms(r[r.length - 1].end)) <= ms(e.start));
    if (row) row.push(e);
    else rows.push([e]);
  }
  return rows;
}

/** The hours to show, as whole hours: 07 to 19, widened to take in any entry earlier or later. */
export function hourSpan(entries: readonly WeekEntry[], zone: string, from = 7, to = 19): { from: number; to: number } {
  let [first, last] = [from * 60, to * 60];
  for (const e of entries) {
    if (e.allDay || !e.start || !e.end) continue;
    first = Math.min(first, minuteOf(formatTime(e.start, zone)));
    last = Math.max(last, dateIn(e.end, zone) !== dateIn(e.start, zone) ? 24 * 60 : minuteOf(formatTime(e.end, zone)));
  }
  return { from: Math.floor(first / 60), to: Math.ceil(last / 60) };
}

/** Where a time falls across the span, 0 to 1. */
export function positionOf(instant: string, zone: string, span: { from: number; to: number }, day: string): number {
  const minute = dateIn(instant, zone) > day ? 24 * 60 : minuteOf(formatTime(instant, zone));
  return Math.min(Math.max((minute - span.from * 60) / ((span.to - span.from) * 60), 0), 1);
}

/** "4h30", "45m", "2h". */
export const duration = (minutes: number): string =>
  minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h${minutes % 60 ? String(minutes % 60).padStart(2, "0") : ""}`;

export interface DayTelemetry {
  /** Office-day minutes with nothing in them. */
  free: number;
  /** "07:30" to "18:30": the first start and last end, or "" on an empty day. */
  first: string;
  last: string;
}

/** Free time within the office day, and the day's first start and last end. */
export function telemetry(day: readonly WeekEntry[], zone: string, dayStart: string, dayEnd: string): DayTelemetry {
  const [open, close] = [minuteOf(dayStart), minuteOf(dayEnd)];
  const spans = day.map((e) => [minuteOf(formatTime(e.start, zone)), dateIn(e.end, zone) !== dateIn(e.start, zone) ? 24 * 60 : minuteOf(formatTime(e.end, zone))] as const);
  let busy = 0;
  let reached = open;
  for (const [s, e] of [...spans].sort((a, b) => a[0] - b[0])) {
    const [from, to] = [Math.max(s, reached), Math.min(e, close)];
    if (to > from) busy += to - from;
    reached = Math.max(reached, Math.min(e, close));
  }
  if (spans.length === 0) return { free: close - open, first: "", last: "" };
  return { free: close - open - busy, first: clockOf(Math.min(...spans.map((s) => s[0]))), last: clockOf(Math.min(Math.max(...spans.map((s) => s[1])), 24 * 60 - 1)) };
}

/** Two clashing meetings and how long they overlap. */
export interface Overlap {
  a: string;
  b: string;
  from: string;
  to: string;
  minutes: number;
}

export interface Conflict {
  /** The clashing meetings, by start. */
  ids: string[];
  /** The span every overlap in it covers: "CONFLICT: 09:30–10:00". */
  from: string;
  to: string;
  pairs: Overlap[];
}

/** A day's stream: single meetings, and clashing meetings bracketed together as one conflict. */
export type StreamItem<T> = { kind: "one"; entry: T } | { kind: "conflict"; conflict: Conflict; entries: T[] };

/** The day's meetings in order, with clashing meetings that overlap one another grouped into one conflict. */
export function stream<T extends WeekEntry>(day: readonly T[]): StreamItem<T>[] {
  const out: StreamItem<T>[] = [];
  for (const e of [...day].sort(byStart)) {
    const last = out[out.length - 1];
    if (e.clash && last?.kind === "conflict" && last.entries.some((x) => overlaps(x, e))) last.entries.push(e);
    else if (e.clash && last?.kind === "one" && last.entry.clash && overlaps(last.entry, e)) out[out.length - 1] = { kind: "conflict", entries: [last.entry, e], conflict: { ids: [], from: "", to: "", pairs: [] } };
    else out.push({ kind: "one", entry: e });
  }
  for (const item of out) if (item.kind === "conflict") item.conflict = conflictOf(item.entries);
  return out;
}

function conflictOf(entries: readonly WeekEntry[]): Conflict {
  const pairs: Overlap[] = [];
  entries.forEach((a, i) => entries.slice(i + 1).forEach((b) => {
    if (!overlaps(a, b)) return;
    const [from, to] = [ms(a.start) > ms(b.start) ? a.start : b.start, ms(a.end) < ms(b.end) ? a.end : b.end];
    pairs.push({ a: a.id, b: b.id, from, to, minutes: Math.round((ms(to) - ms(from)) / 60_000) });
  }));
  const from = pairs.map((p) => p.from).sort((x, y) => ms(x) - ms(y))[0] ?? "";
  const to = pairs.map((p) => p.to).sort((x, y) => ms(y) - ms(x))[0] ?? "";
  return { ids: entries.map((e) => e.id), from, to, pairs };
}
