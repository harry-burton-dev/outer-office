// Series re-key (OUT-83, v0.3-brief.md section 4, D9). When Outlook changes a
// series' pattern, every occurrence gets a new original start, so an import
// sees the old occurrences gone and new ones added. Within one series those
// two sets are paired by order of start. Pure.
import type { ImportDiff, ImportedEvent, StoredEvent } from "./types";

/** A pair further apart than this isn't the same meeting moved by a pattern change. */
const MAX_SHIFT_MS = 7 * 86_400_000;

export interface RekeyPair {
  from: StoredEvent;
  to: ImportedEvent;
}

export interface SeriesRekey {
  seriesId: string;
  subject: string;
  pairs: readonly RekeyPair[];
  /**
   * True when the pairing can't be trusted: the counts differ, or a pair is
   * a week or more apart. A sync holds such an import back; a manual import
   * lists it, and leaves office data where it is.
   */
  ambiguous: boolean;
}

const byStart = <T extends { start: string }>(list: T[]): T[] => list.sort((a, b) => a.start.localeCompare(b.start));

function groupBySeries<T extends { seriesId?: string; recurrenceId: string; start: string }>(list: readonly T[]): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const e of list) {
    if (!e.seriesId || e.recurrenceId === "") continue;
    groups.set(e.seriesId, [...(groups.get(e.seriesId) ?? []), e]);
  }
  return groups;
}

/** The items of `list` that start within a week of the span of `other`. */
function near<T extends { start: string }>(list: readonly T[], other: readonly { start: string }[]): T[] {
  const starts = other.map((e) => Date.parse(e.start));
  const [first, last] = [Math.min(...starts) - MAX_SHIFT_MS, Math.max(...starts) + MAX_SHIFT_MS];
  return list.filter((e) => Date.parse(e.start) > first && Date.parse(e.start) < last);
}

/** The seriesId of the pairs of meetings that came back with new Outlook IDs (see sameMeetings). */
export const NEW_IDS = "new-outlook-ids";

const sameKey = (e: { subject: string; start: string; end: string }): string => `${e.subject}\u0000${Date.parse(e.start)}\u0000${Date.parse(e.end)}`;

/**
 * Gone meetings that are in the file again with a new key: the same subject, start and end,
 * one to one. Outlook or the sync's route can change a meeting's ID (an .ics diary first
 * synced from Graph, say), and without this its notes would stay on a gone copy.
 */
function sameMeetings(gone: readonly StoredEvent[], added: readonly ImportedEvent[], paired: ReadonlySet<StoredEvent>): SeriesRekey | null {
  const count = <T extends { subject: string; start: string; end: string }>(list: readonly T[]) => {
    const by = new Map<string, T[]>();
    for (const e of list) by.set(sameKey(e), [...(by.get(sameKey(e)) ?? []), e]);
    return by;
  };
  const olds = count(gone.filter((e) => !paired.has(e)));
  const news = count(added);
  const pairs: RekeyPair[] = [];
  for (const [key, from] of olds) {
    const to = news.get(key);
    if (from.length === 1 && to?.length === 1) pairs.push({ from: from[0]!, to: to[0]! });
  }
  return pairs.length === 0 ? null : { seriesId: NEW_IDS, subject: "Meetings with new Outlook IDs", pairs: pairs.sort((x, y) => x.from.start.localeCompare(y.from.start)), ambiguous: false };
}

/**
 * Each series where this diff marks occurrences gone and adds others near
 * them, then any other gone meetings that came back with new keys (sameMeetings). An occurrence that only joins the end of the window as days pass is
 * not near a gone one, so an ordinary deletion is never read as a re-key.
 */
export function findRekeys(diff: Pick<ImportDiff, "added" | "gone">): SeriesRekey[] {
  const gone = groupBySeries(diff.gone);
  const added = groupBySeries(diff.added);
  const rekeys: SeriesRekey[] = [];
  for (const [seriesId, olds] of gone) {
    const news = added.get(seriesId);
    if (!news) continue;
    const [from, to] = [byStart(near(olds, news)), byStart(near(news, olds))];
    if (from.length === 0 || to.length === 0) continue;
    const pairs = from.slice(0, to.length).map((f, i) => ({ from: f, to: to[i]! }));
    const far = pairs.some((p) => Math.abs(Date.parse(p.to.start) - Date.parse(p.from.start)) >= MAX_SHIFT_MS);
    rekeys.push({ seriesId, subject: to[0]?.subject ?? from[0]?.subject ?? "", pairs, ambiguous: from.length !== to.length || far });
  }
  rekeys.sort((a, b) => a.seriesId.localeCompare(b.seriesId));
  const paired = new Set(rekeys.filter((r) => !r.ambiguous).flatMap((r) => r.pairs.map((p) => p.from)));
  const pairedTo = new Set(rekeys.filter((r) => !r.ambiguous).flatMap((r) => r.pairs.map((p) => p.to)));
  const same = sameMeetings(diff.gone, diff.added.filter((e) => !pairedTo.has(e)), paired);
  return same ? [...rekeys, same] : rekeys;
}

/** The reason a sync is held back when a series changed in a way it can't pair. */
export const SHAPE_REASON = "series changed shape";
