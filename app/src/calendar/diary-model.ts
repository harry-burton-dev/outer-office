// What the diary calendar draws, without FullCalendar: an entry, the two views,
// and the days a view shows. Pure, so the models that build entries can use it.

/** One diary entry. `start` and `end` are ISO instants in UTC (ending in Z). */
export interface DiaryEvent {
  id: string;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  /** The event's colour, from its first tag. */
  colour?: string;
  /** Its lane on a day that splits (see domain/lanes.ts): Primary, or column `col` of `cols` in the side lane. Left out keeps the full width. */
  lane?: "primary" | { col: number; cols: number };
}

export type DiaryView = "day" | "week";

export const MONDAY = 1;
const DAY_MS = 86_400_000;

export const addDay = (date: string, days: number): string => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
export const weekday = (date: string): number => new Date(`${date}T00:00:00Z`).getUTCDay();

/** The days a view shows, first and after-last, as YYYY-MM-DD: the date itself, or its Monday-to-Sunday week. */
export function viewRange(view: DiaryView, date: string): { first: string; end: string } {
  if (view === "day") return { first: date, end: addDay(date, 1) };
  const first = addDay(date, -((weekday(date) - MONDAY + 7) % 7));
  return { first, end: addDay(first, 7) };
}
