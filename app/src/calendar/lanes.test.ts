// @vitest-environment node
import { describe, expect, test } from "vitest";
import { isHoldTitle, lanes, type LaneEntry } from "./lanes";

const at = (day: number, clock: string) => `2026-12-${String(day).padStart(2, "0")}T${clock}:00.000Z`;
const entry = (id: string, day: number, from: string, to: string, over: Partial<LaneEntry> = {}): LaneEntry =>
  ({ id, start: at(day, from), end: at(day, to), allDay: false, hold: false, ...over });

// The planted Wednesday, in UTC, with an office day of 08:00 to 18:00.
const WEDNESDAY = [
  entry("breakfast", 9, "07:30", "08:15"),
  entry("board", 9, "09:00", "10:00"),
  entry("roundtable", 9, "09:30", "11:30"),
  entry("investor", 9, "09:30", "10:30"),
  entry("hold", 9, "11:00", "12:00", { hold: true }),
  entry("budget", 9, "11:30", "12:00"),
  entry("lunch", 9, "12:15", "12:45"),
  entry("press", 9, "12:30", "13:00"),
  entry("visit", 9, "14:00", "17:00"),
  entry("speech", 9, "15:00", "15:30"),
];
const QUIET_THURSDAY = [entry("bilateral", 10, "10:30", "11:30")];

const laneOf = (id: string, all = lanes([...WEDNESDAY, ...QUIET_THURSDAY], "UTC", "08:00", "18:00")) => all.get(id);

describe("lanes", () => {
  test("firm meetings that lose no overlap stay in Primary", () => {
    for (const id of ["board", "lunch", "visit"]) expect(laneOf(id), id).toEqual({ lane: "primary" });
  });

  test("the later of two overlapping meetings goes to the side lane, and so does a hold", () => {
    expect(laneOf("roundtable")).toMatchObject({ lane: "side" });
    expect(laneOf("budget")).toMatchObject({ lane: "side" });
    expect(laneOf("press")).toMatchObject({ lane: "side" });
    expect(laneOf("speech")).toMatchObject({ lane: "side" });
  });

  test("a meeting before the office day opens is fringe, in the side lane", () => {
    expect(laneOf("breakfast")).toMatchObject({ lane: "side" });
  });

  test("in the side lane, a meeting that overlaps one shown collapses into its +N more", () => {
    // Roundtable and Investor call start together; the longer Roundtable shows, and the call
    // and the 11:00 hold, which both overlap it, collapse under it. Budget check-in starts as
    // Roundtable ends, so it shows.
    expect(laneOf("roundtable")).toEqual({ lane: "side", more: ["investor", "hold"] });
    expect(laneOf("investor")).toEqual({ lane: "hidden", under: "roundtable" });
    expect(laneOf("hold")).toEqual({ lane: "hidden", under: "roundtable" });
    expect(laneOf("budget")).toEqual({ lane: "side", more: [] });
  });

  test("a day with nothing for the side lane does not split", () => {
    expect(laneOf("bilateral")).toBeUndefined();
  });

  test("all-day entries keep the full width", () => {
    const all = lanes([...WEDNESDAY, entry("leave", 9, "00:00", "23:59", { allDay: true })], "UTC", "08:00", "18:00");
    expect(all.get("leave")).toBeUndefined();
  });
});

describe("isHoldTitle", () => {
  test("a title starting with the word Hold", () => {
    expect(["Hold: sector call", "HOLD - budget", "hold"].map(isHoldTitle)).toEqual([true, true, true]);
    expect(["Holdings review", "Threshold talk", "On hold"].map(isHoldTitle)).toEqual([false, false, false]);
  });
});
