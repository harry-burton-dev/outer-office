// @vitest-environment node
import { describe, expect, test } from "vitest";
import { findRekeys, NEW_IDS } from "./rekey";
import type { ImportedEvent, StoredEvent } from "./types";

const at = (start: string, seriesId = "s1"): ImportedEvent => ({
  uid: seriesId, recurrenceId: start, start, end: start, allDay: false, subject: "Weekly", location: "", organizer: "", categories: "",
  showAs: "busy", masked: false, sourceModified: "", kind: "occurrence", seriesId,
});
const stored = (start: string, seriesId = "s1"): StoredEvent => ({ ...at(start, seriesId), id: start, principal: "p", gone: false, moves: 0 });
const weeks = ["2026-11-02T10:00:00.000Z", "2026-11-09T10:00:00.000Z", "2026-11-16T10:00:00.000Z"];
const anHourLater = (iso: string) => new Date(Date.parse(iso) + 3_600_000).toISOString();

describe("findRekeys", () => {
  test("old and new occurrences of one series pair by start, and equal counts near each other are unambiguous", () => {
    const [r] = findRekeys({ gone: weeks.map((w) => stored(w)), added: weeks.map((w) => at(anHourLater(w))) });
    expect(r?.ambiguous).toBe(false);
    expect(r?.pairs.map((p) => [p.from.start, p.to.start])).toEqual(weeks.map((w) => [w, anHourLater(w)]));
  });

  test("a pattern change that also drops an occurrence is ambiguous", () => {
    const [r] = findRekeys({ gone: weeks.map((w) => stored(w)), added: weeks.slice(0, 2).map((w) => at(anHourLater(w))) });
    expect(r?.ambiguous).toBe(true);
  });

  test("other series, and single events, are never paired", () => {
    expect(findRekeys({ gone: [stored(weeks[0]!, "s1")], added: [at(anHourLater(weeks[0]!), "s2")] })).toEqual([]);
    const single = { ...at(anHourLater(weeks[0]!)), recurrenceId: "", seriesId: "" };
    expect(findRekeys({ gone: [stored(weeks[0]!)], added: [single] })).toEqual([]);
  });
});

describe("meetings with new keys", () => {
  const single = (uid: string, start: string, subject = "Board"): ImportedEvent => ({ ...at(start, ""), uid, recurrenceId: "", kind: "single", seriesId: "", subject, end: anHourLater(start) });
  const kept = (e: ImportedEvent): StoredEvent => ({ ...e, id: e.uid, principal: "p", gone: false, moves: 0 });

  test("a gone meeting pairs with an added one of the same subject, start and end, one to one", () => {
    const [r] = findRekeys({ gone: [kept(single("old", weeks[0]!))], added: [single("new", weeks[0]!)] });
    expect(r).toMatchObject({ seriesId: NEW_IDS, ambiguous: false });
    expect(r!.pairs.map((p) => [p.from.uid, p.to.uid])).toEqual([["old", "new"]]);
  });

  test("two meetings alike, or a different time or subject, are not paired", () => {
    expect(findRekeys({ gone: [kept(single("a", weeks[0]!)), kept(single("b", weeks[0]!))], added: [single("n", weeks[0]!)] })).toEqual([]);
    expect(findRekeys({ gone: [kept(single("a", weeks[0]!))], added: [single("n", weeks[1]!)] })).toEqual([]);
    expect(findRekeys({ gone: [kept(single("a", weeks[0]!))], added: [single("n", weeks[0]!, "Other")] })).toEqual([]);
  });
});
