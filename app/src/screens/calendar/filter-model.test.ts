import { expect, test } from "vitest";
import { filterOptions, matches, placeOf, type FilterFacts } from "./filter-model";

const facts = (over: Partial<FilterFacts> = {}): FilterFacts => ({
  hold: false, routine: false, proposal: false, quiet: false, priority: 4, tags: [], place: "inPerson", prepNeeded: false, cardsIncomplete: false, ...over,
});
const options = filterOptions([{ id: "t1", name: "Travel" }, { id: "t2", name: "Press" }]);
const keep = (f: FilterFacts, ...keys: string[]) => matches(f, new Set(keys), options);

test("with nothing chosen, everything shows", () => {
  expect(keep(facts())).toBe(true);
});

test("options in one group widen: a hard clash or a hold", () => {
  expect(keep(facts({ clash: "hard" }), "status:hard", "status:hold")).toBe(true);
  expect(keep(facts({ hold: true }), "status:hard", "status:hold")).toBe(true);
  expect(keep(facts({ clash: "soft" }), "status:hard", "status:hold")).toBe(false);
});

test("groups narrow each other: P1 and online together", () => {
  expect(keep(facts({ priority: 1, place: "online" }), "priority:1", "place:online")).toBe(true);
  expect(keep(facts({ priority: 1, place: "inPerson" }), "priority:1", "place:online")).toBe(false);
});

test("firm is neither a hold nor routine", () => {
  expect(keep(facts(), "status:firm")).toBe(true);
  expect(keep(facts({ hold: true }), "status:firm")).toBe(false);
  expect(keep(facts({ routine: true }), "status:firm")).toBe(false);
});

test("a tag option matches its tag, and Untagged matches none", () => {
  expect(keep(facts({ tags: ["t2"] }), "tag:t2")).toBe(true);
  expect(keep(facts({ tags: ["t1"] }), "tag:t2")).toBe(false);
  expect(keep(facts(), "tag:none")).toBe(true);
  expect(keep(facts({ tags: ["t1"] }), "tag:none")).toBe(false);
});

test("no priority set is P4", () => {
  expect(keep(facts(), "priority:none")).toBe(true);
  expect(keep(facts({ priority: 2 }), "priority:none")).toBe(false);
});

test("prep: needed, or cards still to finish", () => {
  expect(keep(facts({ prepNeeded: true }), "prep:needed")).toBe(true);
  expect(keep(facts({ cardsIncomplete: true }), "prep:cards")).toBe(true);
  expect(keep(facts(), "prep:needed", "prep:cards")).toBe(false);
});

test("place reads the location: blank, online or in person", () => {
  expect(placeOf(undefined)).toBe("none");
  expect(placeOf("  ")).toBe("none");
  expect(placeOf("Microsoft Teams Meeting")).toBe("online");
  expect(placeOf("Room 2")).toBe("inPerson");
});

test("an unknown key is ignored rather than hiding everything", () => {
  expect(keep(facts(), "tag:gone")).toBe(true);
});

test("the tag group lists each tag by name, then Untagged", () => {
  expect(options.filter((o) => o.group === "tags").map((o) => o.label)).toEqual(["Travel", "Press", "Untagged"]);
});
