import { describe, expect, test } from "vitest";
import type { Event } from "@/domain/selectors";
import { proposedRows } from "./move-dialog";
import { diaryData, type Proposal } from "./calendar-data";

describe("a proposed new meeting counts as busy everywhere", () => {
  const meeting = { id: "p1", _deleted: false, _conflicts: {}, kind: "new", principal: "A", start: "2026-12-09T10:00:00Z", end: "2026-12-09T11:00:00Z", subject: "Sector call", showAs: "free" } as unknown as Proposal;
  const other = { id: "e1", _deleted: false, _conflicts: {}, principal: "A", start: "2026-12-09T10:30:00Z", end: "2026-12-09T11:30:00Z", subject: "Board" } as unknown as Event;

  test("Find a time and the drag check see it as busy, with its subject", () => {
    const [row] = proposedRows([meeting], []);
    expect(row.showAs).toBeUndefined();
    expect(row.subject).toBe("Sector call");
  });

  test("the diary draws it clashing with what it overlaps, though it was proposed as free", () => {
    const data = diaryData([other], [], "A", [], undefined, { layer: "proposed", proposals: [meeting] });
    expect(data.faces.get("proposal::p1")?.clash?.severity).toBe("hard");
    expect(data.faces.get("e1")?.clash).toEqual({ severity: "hard", with: ["Sector call"] });
  });
});
