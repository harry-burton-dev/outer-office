// @vitest-environment node
import { expect, test } from "vitest";
import { addDay, viewRange, weekday } from "./diary-model";

test("viewRange is the day, or its Monday-to-Sunday week", () => {
  expect(viewRange("day", "2026-11-28")).toEqual({ first: "2026-11-28", end: "2026-11-29" });
  expect(viewRange("week", "2026-11-25")).toEqual({ first: "2026-11-23", end: "2026-11-30" });
  expect(viewRange("week", "2026-11-29")).toEqual({ first: "2026-11-23", end: "2026-11-30" });
});

test("addDay crosses months and weekday counts from Sunday", () => {
  expect(addDay("2026-11-30", 1)).toBe("2026-12-01");
  expect(addDay("2026-12-01", -1)).toBe("2026-11-30");
  expect(weekday("2026-11-29")).toBe(0);
});
