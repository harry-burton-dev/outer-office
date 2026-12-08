// Which lane of its day each timed diary entry sits in. A day with anything in the
// side lane splits: Primary on the left (65%), Holds / Clashes / Fringe on the right
// (35%). A day with nothing for the side lane leaves Primary the whole width.
//
// The side lane takes: holds (tentative, or a title starting "Hold"); the later of
// any two meetings that overlap (the shorter if they start together); and meetings
// that start before or end after the office day. In the side lane, a meeting that
// overlaps one already shown collapses into that one's "+N more".
import { dateIn, formatTime } from "@/domain/dates";

export interface LaneEntry {
  id: string;
  start: string;
  end: string;
  allDay: boolean;
  hold: boolean;
}

export type Lane =
  /** Primary, on a day that splits. */
  | { lane: "primary" }
  /** The side lane, with the ids collapsed into its "+N more". */
  | { lane: "side"; more: string[] }
  /** Collapsed into the side entry `under`. */
  | { lane: "hidden"; under: string };

const minuteOf = (clock: string): number => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5));

/** "Hold: sector call", "HOLD - budget", "Hold" all count; "Holdings review" does not. */
export const isHoldTitle = (title: string): boolean => /^\s*hold\b/i.test(title);

const overlaps = (a: LaneEntry, b: LaneEntry): boolean => Date.parse(a.start) < Date.parse(b.end) && Date.parse(b.start) < Date.parse(a.end);

/** Later start loses; at the same start, the shorter loses; then the id, so the result is stable. */
const loses = (a: LaneEntry, b: LaneEntry): boolean => {
  const byStart = Date.parse(a.start) - Date.parse(b.start);
  if (byStart !== 0) return byStart > 0;
  const byLength = (Date.parse(a.end) - Date.parse(a.start)) - (Date.parse(b.end) - Date.parse(b.start));
  return byLength !== 0 ? byLength < 0 : a.id > b.id;
};

/**
 * The lane of each timed entry on a day that splits. Entries on days that do not
 * split, and all-day entries, are left out: they keep the full width.
 */
export function lanes(entries: readonly LaneEntry[], zone: string, dayStart: string, dayEnd: string): Map<string, Lane> {
  const out = new Map<string, Lane>();
  const timed = entries.filter((e) => !e.allDay && e.start && e.end);
  const byDay = new Map<string, LaneEntry[]>();
  for (const e of timed) byDay.set(dateIn(e.start, zone), [...(byDay.get(dateIn(e.start, zone)) ?? []), e]);
  const [open, close] = [minuteOf(dayStart), minuteOf(dayEnd)];
  const fringe = (e: LaneEntry) => {
    const ends = dateIn(e.end, zone) !== dateIn(e.start, zone) ? 24 * 60 : minuteOf(formatTime(e.end, zone));
    return minuteOf(formatTime(e.start, zone)) < open || ends > close;
  };

  for (const day of byDay.values()) {
    const side = day.filter((e) => e.hold || fringe(e) || day.some((other) => other !== e && overlaps(e, other) && loses(e, other)));
    if (side.length === 0) continue;
    for (const e of day) if (!side.includes(e)) out.set(e.id, { lane: "primary" });
    const shown: { entry: LaneEntry; more: string[] }[] = [];
    for (const e of [...side].sort((a, b) => (loses(a, b) ? 1 : -1))) {
      const host = shown.find((s) => overlaps(s.entry, e));
      if (host) {
        host.more.push(e.id);
        out.set(e.id, { lane: "hidden", under: host.entry.id });
      } else shown.push({ entry: e, more: [] });
    }
    for (const s of shown) out.set(s.entry.id, { lane: "side", more: s.more });
  }
  return out;
}
