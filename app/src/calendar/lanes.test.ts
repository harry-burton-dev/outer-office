// @vitest-environment node
import { describe, expect, test } from "vitest";
import { collisions, isHoldTitle, lanes, splitDays, type LaneEntry } from "./lanes";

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
    expect(laneOf("budget")).toMatchObject({ lane: "hidden" });
    expect(laneOf("press")).toMatchObject({ lane: "side" });
    expect(laneOf("speech")).toMatchObject({ lane: "side" });
  });

  test("a meeting before the office day opens is fringe, in the side lane", () => {
    expect(laneOf("breakfast")).toMatchObject({ lane: "side" });
  });

  test("in the side lane, a meeting that overlaps one shown collapses into its +N more", () => {
    // Roundtable and Investor call start together; the longer Roundtable shows and the call
    // collapses under it. Budget check-in overlaps the 11:00 hold, which shows, so it collapses there.
    expect(laneOf("roundtable")).toMatchObject({ lane: "side", more: ["investor"] });
    expect(laneOf("investor")).toEqual({ lane: "hidden", under: "roundtable" });
    expect(laneOf("hold")).toMatchObject({ lane: "side", more: ["budget"] });
    expect(laneOf("budget")).toEqual({ lane: "hidden", under: "hold" });
  });

  test("a hold never collapses: overlapping side entries sit side by side", () => {
    expect(laneOf("roundtable")).toMatchObject({ col: 0, cols: 2 });
    expect(laneOf("hold")).toMatchObject({ col: 1, cols: 2 });
    expect(laneOf("speech")).toMatchObject({ col: 0, cols: 1 });
    const holds = [entry("h1", 11, "10:00", "11:00", { hold: true }), entry("h2", 11, "10:00", "11:00", { hold: true }), entry("h3", 11, "10:30", "11:30", { hold: true })];
    const all = lanes(holds, "UTC", "08:00", "18:00");
    expect(["h1", "h2", "h3"].map((id) => all.get(id))).toEqual([
      { lane: "side", more: [], col: 0, cols: 3 },
      { lane: "side", more: [], col: 1, cols: 3 },
      { lane: "side", more: [], col: 2, cols: 3 },
    ]);
  });

  test("splitDays names the days with a side lane", () => {
    const all = [...WEDNESDAY, ...QUIET_THURSDAY];
    expect([...splitDays(all, lanes(all, "UTC", "08:00", "18:00"), "UTC")]).toEqual(["2026-12-09"]);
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

describe("collisions", () => {
  test("three meetings in the same half hour: the first confirmed one stays, the rest collapse into its +2 Clashes", () => {
    const { more, under } = collisions(WEDNESDAY);
    expect(more.get("board")).toEqual(["roundtable", "investor"]);
    expect(under.get("investor")).toBe("board");
    expect(more.size).toBe(1);
  });

  test("a hold never stays over a confirmed meeting", () => {
    const { more } = collisions([entry("h", 11, "09:00", "10:00", { hold: true }), entry("x", 11, "09:10", "10:00"), entry("y", 11, "09:20", "10:00")]);
    expect(more.get("x")).toEqual(["h", "y"]);
  });

  test("two meetings at once do not collapse", () => {
    expect(collisions([entry("a", 11, "09:00", "10:00"), entry("b", 11, "09:00", "10:00")]).more.size).toBe(0);
  });
});
