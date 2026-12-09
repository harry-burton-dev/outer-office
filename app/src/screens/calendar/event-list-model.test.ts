// @vitest-environment node
import { describe, expect, test } from "vitest";
import type { RowOf } from "@trellis/framework";
import { DEFAULT_FILTER, filterRows, listRows, type ListFilter } from "./event-list-model";

const NOW = "2026-12-08T12:00:00.000Z";

const ev = (id: string, start: string, over: Partial<RowOf<"events">> = {}) =>
  ({ id, _deleted: false, principal: "p1", subject: id, start, end: new Date(Date.parse(start) + 3_600_000).toISOString(), location: "", sourceModified: "", ...over }) as RowOf<"events">;

const events = [
  ev("Budget", "2026-12-09T10:00:00.000Z", { location: "Room 4", sourceModified: "2026-12-01T00:00:00Z" }),
  ev("Lunch", "2026-12-09T10:30:00.000Z", { sourceModified: "2026-12-05T00:00:00Z" }),
  ev("Archive review", "2026-12-07T09:00:00.000Z"),
  ev("Board", "2026-12-10T09:00:00.000Z", { gone: true }),
  ev("Press", "2026-12-11T09:00:00.000Z", { moves: 1 }),
  ev("Other principal", "2026-12-09T10:00:00.000Z", { principal: "p2" }),
  ev("Secret", "2026-12-12T09:00:00.000Z", { masked: true, location: "Hidden room" }),
];
const overlays = [{ id: "o1", event: "Press", flagged: true, notes: "Bring notes" }] as RowOf<"overlays">[];
const cards = [{ id: "c1", event: "Budget" }, { id: "c2", event: "Budget" }] as RowOf<"cards">[];
const tasks = [{ id: "t1", event: "Lunch", done: false }, { id: "t2", event: "Lunch", done: true }] as RowOf<"tasks">[];

const rows = listRows({ principal: "p1", events, overlays, cards, tasks, zone: "UTC" });
const titles = (filter: Partial<ListFilter>) => filterRows(rows, { ...DEFAULT_FILTER, ...filter }, NOW).map((r) => r.title);

describe("listRows", () => {
  test("one row per event of the principal's, with the office's side", () => {
    const budget = rows.find((r) => r.id === "Budget")!;
    expect(budget).toMatchObject({ title: "Budget", location: "Room 4", clashesWith: ["Lunch"], prepCards: 2, openTasks: 0 });
    expect(rows.find((r) => r.id === "Lunch")).toMatchObject({ openTasks: 1, clashesWith: ["Budget"] });
    expect(rows.find((r) => r.id === "Press")).toMatchObject({ flagged: true, moved: true, notes: true });
    expect(rows.map((r) => r.id)).not.toContain("Other principal");
  });

  test("a private meeting shows as private, with no place", () => {
    expect(rows.find((r) => r.id === "Secret")).toMatchObject({ title: "Private, busy", location: "" });
  });
});

describe("filterRows", () => {
  test("by default: upcoming, not cancelled, soonest first", () => {
    expect(titles({})).toEqual(["Budget", "Lunch", "Press", "Private, busy"]);
  });

  test("dates: past, and all", () => {
    expect(titles({ when: "past" })).toEqual(["Archive review"]);
    expect(titles({ when: "all" })).toHaveLength(5);
  });

  test("show: clashes, prep cards, open tasks, flagged, moved, cancelled", () => {
    expect(titles({ show: "clashes" })).toEqual(["Budget", "Lunch"]);
    expect(titles({ show: "prep" })).toEqual(["Budget"]);
    expect(titles({ show: "tasks" })).toEqual(["Lunch"]);
    expect(titles({ show: "flagged" })).toEqual(["Press"]);
    expect(titles({ show: "moved" })).toEqual(["Press"]);
    expect(titles({ show: "cancelled" })).toEqual(["Board"]);
  });

  test("search matches every word against title or place, ignoring case", () => {
    expect(titles({ search: "room 4" })).toEqual(["Budget"]);
    expect(titles({ search: "LUNCH" })).toEqual(["Lunch"]);
    expect(titles({ search: "hidden" })).toEqual([]);
  });

  test("sort: latest first, title, and last changed in Outlook", () => {
    expect(titles({ sort: "latest" })).toEqual(["Private, busy", "Press", "Lunch", "Budget"]);
    expect(titles({ sort: "title" })).toEqual(["Budget", "Lunch", "Press", "Private, busy"]);
    expect(titles({ sort: "changed" }).slice(0, 2)).toEqual(["Lunch", "Budget"]);
  });
});
