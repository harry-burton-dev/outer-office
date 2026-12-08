// @vitest-environment node
// Meetings that come back with new Outlook IDs (OUT-92): edge cases of the one-to-one pairing.
import { describe, expect, test } from "vitest";
import { findRekeys } from "./rekey";
import { diffImport, marksMostGone } from "./diff";
import type { ImportedEvent, StoredEvent } from "./types";

const base = {
  allDay: false, location: "", organizer: "", categories: "", showAs: "busy", masked: false, sourceModified: "",
} as const;
const anHourLater = (iso: string) => new Date(Date.parse(iso) + 3_600_000).toISOString();
const single = (uid: string, start: string, subject = "Board", end = anHourLater(start)): ImportedEvent =>
  ({ ...base, uid, recurrenceId: "", kind: "single", seriesId: "", subject, start, end });
const kept = (e: ImportedEvent): StoredEvent => ({ ...e, id: `${e.uid}|${e.recurrenceId}`, principal: "p", gone: false, moves: 0 });
const days = Array.from({ length: 10 }, (_, i) => new Date(Date.UTC(2026, 10, 2 + i, 10)).toISOString());

describe("meetings with new keys, beyond the author's cases", () => {
  test("one gone meeting and two added alike are not paired", () => {
    const rekeys = findRekeys({ gone: [kept(single("old", days[0]!))], added: [single("n1", days[0]!), single("n2", days[0]!)] });
    expect(rekeys).toEqual([]);
  });

  test("the same instant written in a different ISO form still pairs", () => {
    const stored = kept(single("old", "2026-11-02T10:00:00.000Z", "Board", "2026-11-02T11:00:00.000Z"));
    const added = single("new", "2026-11-02T10:00:00Z", "Board", "2026-11-02T11:00:00Z");
    const rekeys = findRekeys({ gone: [stored], added: [added] });
    expect(rekeys.flatMap((r) => r.pairs.map((p) => [p.from.uid, p.to.uid]))).toEqual([["old", "new"]]);
  });

  test("occurrences already paired by an unambiguous series re-key are not paired a second time", () => {
    const occ = (uid: string, recurrenceId: string, start: string): ImportedEvent =>
      ({ ...base, uid, recurrenceId, kind: "occurrence", seriesId: "s1", subject: "Weekly", start, end: anHourLater(start) });
    const weeks = [days[0]!, days[7]!];
    const gone = weeks.map((w) => kept(occ("s1", `old-${w}`, w)));
    const added = weeks.map((w) => occ("s1", `new-${w}`, w));
    const rekeys = findRekeys({ gone, added });
    const pairs = rekeys.filter((r) => !r.ambiguous).flatMap((r) => r.pairs);
    expect(pairs).toHaveLength(2);
    expect(new Set(pairs.map((p) => p.from)).size).toBe(2);
    expect(new Set(pairs.map((p) => p.to)).size).toBe(2);
  });

  test("a file missing most meetings, with only a couple come back under new IDs, still marks most gone", () => {
    const stored = days.map((d, i) => kept(single(`m${i}`, d, `Meeting ${i}`)));
    const back = [single("x0", days[0]!, "Meeting 0"), single("x1", days[1]!, "Meeting 1")];
    const diff = diffImport(stored, {
      events: back, rangeStart: days[0]!, rangeEnd: anHourLater(days[9]!), droppedPrivate: 0, maskedPrivate: 0, warnings: [],
    });
    expect(diff.gone).toHaveLength(10);
    expect(diff.rekeys?.flatMap((r) => r.pairs)).toHaveLength(2);
    expect(marksMostGone(diff)).toBe(true);
  });

  test("a whole diary that came back under new IDs does not mark most gone", () => {
    const stored = days.map((d, i) => kept(single(`m${i}`, d, `Meeting ${i}`)));
    const back = days.map((d, i) => single(`x${i}`, d, `Meeting ${i}`));
    const diff = diffImport(stored, {
      events: back, rangeStart: days[0]!, rangeEnd: anHourLater(days[9]!), droppedPrivate: 0, maskedPrivate: 0, warnings: [],
    });
    expect(diff.gone).toHaveLength(10);
    expect(marksMostGone(diff)).toBe(false);
  });
});
