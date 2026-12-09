// @vitest-environment node
import { describe, expect, test } from "vitest";
import type { Clash, ClashSeverity } from "@/domain/clashes";
import { duration, hourSpan, packRows, positionOf, stream, telemetry, timedOn, weekDays, type WeekEntry } from "./week-model";

const at = (day: number, clock: string) => `2026-12-${String(day).padStart(2, "0")}T${clock}:00.000Z`;
const entry = (id: string, day: number, from: string, to: string, clash = false): WeekEntry => ({ id, start: at(day, from), end: at(day, to), allDay: false, clash });
const pair = (first: string, second: string, severity: ClashSeverity = "hard"): Clash => ({ first, second, severity, at: "" });

// The planted Wednesday, in UTC, with an office day of 08:00 to 18:00.
const WEDNESDAY = [
  entry("breakfast", 9, "07:30", "08:15"),
  entry("board", 9, "09:00", "10:00", true),
  entry("roundtable", 9, "09:30", "11:30", true),
  entry("investor", 9, "09:30", "10:30", true),
  entry("lunch", 9, "12:15", "12:45"),
  entry("visit", 9, "14:00", "18:30"),
];
const ids = (rows: WeekEntry[][]) => rows.map((r) => r.map((e) => e.id));

describe("week model", () => {
  test("weekDays runs Monday to Sunday", () => {
    expect(weekDays("2026-12-09")).toEqual(["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"]);
  });

  test("a day expands into as many rows as it has meetings at once", () => {
    expect(ids(packRows(timedOn(WEDNESDAY, "2026-12-09", "UTC")))).toEqual([
      ["breakfast", "board", "lunch", "visit"],
      ["roundtable"],
      ["investor"],
    ]);
  });

  test("a label running past its bar pushes the next meeting to another row", () => {
    const day = [entry("a", 9, "09:00", "09:15"), entry("b", 9, "09:30", "10:00")];
    expect(ids(packRows(day))).toEqual([["a", "b"]]);
    expect(ids(packRows(day, (e) => Date.parse(e.start) + 45 * 60_000))).toEqual([["a"], ["b"]]);
  });

  test("the hours run 07 to 19, widened for anything outside", () => {
    expect(hourSpan(WEDNESDAY, "UTC")).toEqual({ from: 7, to: 19 });
    expect(hourSpan([...WEDNESDAY, entry("dinner", 9, "19:00", "21:15")], "UTC")).toEqual({ from: 7, to: 22 });
    expect(positionOf(at(9, "13:00"), "UTC", { from: 7, to: 19 }, "2026-12-09")).toBe(0.5);
  });

  test("telemetry: free office time, first start and last end", () => {
    // Busy inside 08:00–18:00: 08:00–08:15, 09:00–11:30, 12:15–12:45, 14:00–18:00 = 15 + 150 + 30 + 240 = 435; free 165.
    expect(telemetry(timedOn(WEDNESDAY, "2026-12-09", "UTC"), "UTC", "08:00", "18:00")).toEqual({ free: 165, first: "07:30", last: "18:30" });
    expect(telemetry([], "UTC", "08:00", "18:00")).toEqual({ free: 600, first: "", last: "" });
    expect([duration(165), duration(45), duration(120)]).toEqual(["2h45", "45m", "2h"]);
  });

  test("meetings clashes() pairs are bracketed as one conflict, with each pair's severity and overlap", () => {
    const found = [pair("board", "roundtable"), pair("board", "investor"), pair("roundtable", "investor", "soft")];
    const items = stream(timedOn(WEDNESDAY, "2026-12-09", "UTC"), found);
    expect(items.map((i) => (i.kind === "one" ? i.entry.id : i.conflict.ids))).toEqual(["breakfast", ["board", "roundtable", "investor"], "lunch", "visit"]);
    const conflict = items[1].kind === "conflict" ? items[1].conflict : undefined;
    expect(conflict?.severity).toBe("hard");
    expect(conflict?.from).toBe(at(9, "09:30"));
    expect(conflict?.to).toBe(at(9, "10:30"));
    expect(conflict?.pairs.map((p) => [p.a, p.b, p.severity, p.minutes])).toEqual([["board", "roundtable", "hard", 30], ["board", "investor", "hard", 30], ["roundtable", "investor", "soft", 60]]);
  });

  test("overlapping meetings clashes() does not pair (quiet ones, a linked child in its parent) are not bracketed", () => {
    const items = stream([entry("a", 9, "09:00", "10:00"), entry("b", 9, "09:30", "10:30")], []);
    expect(items.map((i) => i.kind)).toEqual(["one", "one"]);
  });

  test("two meetings that each clash only with a third share its bracket, but are not paired with each other", () => {
    const day = [entry("long", 9, "09:00", "12:00"), entry("early", 9, "09:00", "09:30"), entry("mid", 9, "10:00", "10:30"), entry("late", 9, "11:30", "12:30")];
    const items = stream(day, [pair("long", "early", "soft"), pair("long", "late", "soft")]);
    expect(items.map((i) => (i.kind === "one" ? i.entry.id : i.conflict.ids))).toEqual([["long", "early", "late"], "mid"]);
    const conflict = items[0].kind === "conflict" ? items[0].conflict : undefined;
    expect(conflict?.severity).toBe("soft");
    expect(conflict?.pairs.map((p) => [p.a, p.b])).toEqual([["long", "early"], ["long", "late"]]);
  });

  test("a clash with time away (an all-day engagement) is not streamed", () => {
    const items = stream([entry("a", 9, "09:00", "10:00")], [pair("away", "a", "away")]);
    expect(items.map((i) => i.kind)).toEqual(["one"]);
  });
});
