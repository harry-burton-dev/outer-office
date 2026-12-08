// @vitest-environment node
// JiT (OUT-92): a sync applies what it can read, says what it left, and refuses only a file with nothing readable.
import { describe, expect, test } from "vitest";
import type { RowOf } from "@trellis/framework";
import { MAIN_PAYLOAD } from "@/import/fixtures/diary-payload";
import { UID } from "@/import/fixtures/outlook-ics";
import { parseAutomate, type DiaryEvent, type DiaryPayload } from "@/import/parse-automate";
import type { ImportDiff } from "@/import/types";
import type { ImportApplyInput } from "@/domain/commands/import";
import { applyDiaryUpdate, type ApplyContext } from "./apply-diary";
import type { DiaryUpdate } from "./diary-inbox";

const MASK = { timeZone: "Europe/London", privatePolicy: "mask" } as const;
const updateOf = (payload: DiaryPayload) =>
  ({ principal: "PRINCIPAL-A", path: "x.json", olderPaths: [], generatedAt: "2026-10-19T21:00:00Z", payload }) as unknown as DiaryUpdate;
const payloadOf = (events: readonly DiaryEvent[]): DiaryPayload => ({ ...MAIN_PAYLOAD, count: events.length, events });

function context(runs: ImportDiff[]): ApplyContext {
  const stored = parseAutomate(MAIN_PAYLOAD, MASK).events.map((e, i) => ({ ...e, id: `ev-${i}`, principal: "p1", gone: false, moves: 0 }));
  return {
    principals: [{ id: "p1", code: "PRINCIPAL-A", title: "A" } as unknown as RowOf<"principals">],
    events: stored as unknown as RowOf<"events">[],
    timeZone: "Europe/London", privatePolicy: "mask", now: "2026-10-19T21:05:00Z",
    run: (input: ImportApplyInput) => { runs.push(input.diff); return { ok: true }; },
  };
}

describe("applyDiaryUpdate with a meeting it can't read (JiT)", () => {
  test("the rest is applied, the meeting is not marked gone, and the outcome carries a note saying so", () => {
    const runs: ImportDiff[] = [];
    const events = MAIN_PAYLOAD.events
      .filter((e) => e.iCalUId !== UID.remoteTeam)
      .map((e) => (e.iCalUId === UID.lunch ? { ...e, timeZone: "Pacific Standard Time" } : e));
    const outcome = applyDiaryUpdate(updateOf(payloadOf(events)), context(runs));
    expect(outcome).toMatchObject({ kind: "applied", gone: 1, note: expect.stringMatching(/left as it was/) });
    expect(runs.flatMap((d) => d.gone.map((e) => e.uid))).toEqual([UID.remoteTeam]);
  });

  test("a file in which no meeting can be read is refused, saying what to change, and nothing runs", () => {
    const runs: ImportDiff[] = [];
    const events = MAIN_PAYLOAD.events.map((e) => (e.isAllDay ? { ...e, isAllDay: false } : e)).map((e) => ({ ...e, timeZone: "Pacific Standard Time" }));
    const outcome = applyDiaryUpdate(updateOf(payloadOf(events)), context(runs));
    expect(outcome).toMatchObject({ kind: "refused", reason: expect.stringContaining('Prefer: outlook.timezone="UTC"') });
    expect(runs).toEqual([]);
  });
});
