// @vitest-environment node
// JiT (OUT-92): a sync file with meetings the app can't read leaves their stored copies as they were.
import { describe, expect, test } from "vitest";
import type { RowOf } from "@trellis/framework";
import { MASTER_ID } from "@/import/fixtures/diary-payload";
import { UID } from "@/import/fixtures/outlook-ics";
import { diffImport } from "@/import/diff";
import { parseAutomate } from "@/import/parse-automate";
import type { ImportDiff, StoredEvent } from "@/import/types";
import type { ImportApplyInput } from "@/domain/commands/import";
import { applyDiaryUpdate } from "./apply-diary";
import type { DiaryUpdate } from "./diary-inbox";
import { readGraphCalendar } from "./graph-calendar";
import { graphResponse } from "./testing/graph-file";

const MASK = { timeZone: "Europe/London", privatePolicy: "mask" } as const;
const NAME = "20261019T090000Z.json";

/** The diary as a first sync stored it. */
function storedDiary(): StoredEvent[] {
  const read = readGraphCalendar(graphResponse(), "PRINCIPAL-A", NAME);
  if (!read.ok) throw new Error(read.reason);
  return parseAutomate(read.payload, MASK).events.map((e, i) => ({ ...e, id: `ev-${i}`, principal: "p1", gone: false, moves: 0 }));
}

describe("an unreadable meeting in a calendarView file (JiT)", () => {
  test("an occurrence the app can't read keeps its series' stored copy: it is not marked gone", () => {
    const raw = graphResponse();
    const value = raw.value as Record<string, unknown>[];
    const i = value.findIndex((v) => v.seriesMasterId === MASTER_ID.standUp);
    expect(i).toBeGreaterThanOrEqual(0);
    const broken = value.map((v, j) => (j === i ? { ...v, sensitivity: "secret" } : v));
    const read = readGraphCalendar({ ...raw, value: broken }, "PRINCIPAL-A", NAME);
    if (!read.ok) throw new Error(read.reason);
    expect(read.note).toMatch(/left as it was/);
    const diff = diffImport(storedDiary(), parseAutomate(read.payload, MASK));
    // Graph gives each occurrence its own iCalUId, but the stored copy is keyed by the series UID.
    expect(diff.gone.filter((e) => e.uid === UID.standUp).map((e) => e.recurrenceId)).toEqual([]);
    expect(diff.gone).toEqual([]);
  });

  test("a file whose only readable meeting is cancelled is never applied as an empty diary", () => {
    const raw = graphResponse();
    const value = (raw.value as Record<string, unknown>[]).map((v) => (v.isCancelled === true ? v : { ...v, sensitivity: "secret" }));
    expect(value.some((v) => v.isCancelled === true)).toBe(true);
    const read = readGraphCalendar({ ...raw, value }, "PRINCIPAL-A", NAME);
    if (!read.ok) return; // Refusing the file outright is also right.
    const update = { principal: "PRINCIPAL-A", path: `x/${NAME}`, olderPaths: [], generatedAt: read.generatedAt, payload: read.payload, note: read.note } as unknown as DiaryUpdate;
    const runs: ImportDiff[] = [];
    const outcome = applyDiaryUpdate(update, {
      principals: [{ id: "p1", code: "PRINCIPAL-A", title: "A" } as unknown as RowOf<"principals">],
      events: storedDiary() as unknown as RowOf<"events">[],
      timeZone: "Europe/London", privatePolicy: "mask", now: "2026-10-19T09:05:00Z",
      run: (input: ImportApplyInput) => { runs.push(input.diff); return { ok: true }; },
    });
    expect(runs.flatMap((d) => d.gone)).toEqual([]);
    expect(outcome.kind === "applied" && outcome.gone).toBeFalsy();
  });
});
