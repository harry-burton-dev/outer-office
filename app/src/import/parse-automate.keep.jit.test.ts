// @vitest-environment node
// JiT (OUT-92): parseAutomate leaves an unkeyable meeting out, but keeps its stored copy.
import { expect, test } from "vitest";
import { parseAutomate, type AutomateParseOptions, type DiaryEvent } from "./parse-automate";
import { parseIcs } from "./parse-ics";
import { diffImport } from "./diff";
import type { StoredEvent } from "./types";
import { MAIN_PAYLOAD, MASTER_ID } from "./fixtures/diary-payload";
import { MAIN_FIXTURE, MAIN_WINDOW, UID } from "./fixtures/outlook-ics";

const MASK: AutomateParseOptions = { timeZone: MAIN_WINDOW.timeZone, privatePolicy: "mask" };

test("an occurrence not in UTC keeps its whole series by the series UID, so none of its stored meetings is marked gone (JiT)", () => {
  const before: StoredEvent[] = parseIcs(MAIN_FIXTURE, { ...MAIN_WINDOW, privatePolicy: "mask" }).events
    .map((e, i) => ({ ...e, id: `ev-${i}`, principal: "p1", gone: false, moves: 0 }));
  let changed = false;
  const events = MAIN_PAYLOAD.events.map((e): DiaryEvent => {
    if (changed || e.seriesMasterId !== MASTER_ID.weeklyReview) return e;
    changed = true;
    return { ...e, timeZone: "Pacific Standard Time" };
  });
  const parsed = parseAutomate({ ...MAIN_PAYLOAD, events }, MASK);
  expect(parsed.events.length).toBeGreaterThan(0);
  expect(parsed.warnings).toEqual([expect.stringMatching(/left as it was/)]);
  expect(parsed.keep).toContain(UID.weeklyReview);
  expect(diffImport(before, parsed).gone).toEqual([]);
});
