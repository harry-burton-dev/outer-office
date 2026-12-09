// @vitest-environment node
import { describe, expect, test } from "vitest";
import type { ImportDiff, ImportedEvent, StoredEvent } from "@/import/types";
import { cardAdd, templateSave } from "@/domain/commands/cards";
import { importApply } from "@/domain/commands/import";
import { principalSave } from "@/domain/commands/office";
import { overlaySet } from "@/domain/commands/overlay";
import { scheduleMarkSeen, scheduleScope } from "@/domain/commands/schedule";
import { taskAdd } from "@/domain/commands/tasks";
import { seenId } from "@/domain/home";
import { byId, fails, idOf, NOW, ok, oneDevice, rows, type Device } from "@/domain/commands/testing/world";
import { scheduleEntries } from "./schedule-model";

const SYNC = "2026-11-23T09:00:00.000Z";

const people = (...list: [string, string][]) =>
  JSON.stringify(list.map(([name, response]) => ({ name, address: `${name.split(" ")[0]!.toLowerCase()}@example.org`, type: "required", response, respondedAt: "" })));

const event = (uid: string, over: Partial<ImportedEvent> = {}): ImportedEvent => ({
  uid, recurrenceId: "", start: "2026-11-30T14:00:00Z", end: "2026-11-30T15:00:00Z", allDay: false,
  subject: `Meeting ${uid}`, location: "Room 1", organizer: "organiser@example.com", categories: "",
  showAs: "busy", masked: false, sourceModified: "2026-11-20T09:00:00Z", source: "automate", ...over,
});

const diff = (over: Partial<ImportDiff> = {}): ImportDiff => ({
  rangeStart: "2026-11-01T00:00:00Z", rangeEnd: "2026-12-31T00:00:00Z", added: [], changed: [], gone: [], returned: [],
  unchanged: 0, skippedOlder: 0, droppedPrivate: 0, maskedPrivate: 0, ...over,
});

const stored = (a: Device, principal: string, uid: string): StoredEvent => {
  const row = byId(a, "events", idOf(a, "event", principal, uid));
  if (!row) throw new Error(`no stored event ${uid}`);
  return { ...event(uid), ...row, id: row.id, principal, gone: row.gone ?? false, moves: row.moves ?? 0 } as StoredEvent;
};

const entriesOf = (a: Device, principal: string) => scheduleEntries({
  principal, zone: "UTC", imports: rows(a, "imports"), log: rows(a, "log"), events: rows(a, "events"), overlays: rows(a, "overlays"),
  cards: rows(a, "cards"), tasks: rows(a, "tasks"), history: rows(a, "eventHistory"),
});

/** A diary synced once, with the office's side on two meetings, then synced again with one of each kind of change. */
async function twoSyncs() {
  const a = await oneDevice();
  const principal = ok(a, principalSave, { now: NOW, code: "PRINCIPAL-A", title: "Principal A" });
  ok(a, importApply, {
    now: NOW, principal, file: "Power Automate sync", diff: diff({
      added: [
        event("move", { subject: "Budget check-in", end: "2026-11-30T15:30:00Z" }),
        event("cancel", { subject: "Board meeting", start: "2026-12-01T10:00:00Z", end: "2026-12-01T11:00:00Z" }),
        event("people", { subject: "Press call", start: "2026-12-02T10:00:00Z", end: "2026-12-02T11:00:00Z", attendees: people(["Sam Lee", "no response"], ["Kai Brennan", "accepted"]) }),
        event("other", { subject: "Lunch", start: "2026-12-01T12:00:00Z", end: "2026-12-01T13:00:00Z" }),
      ],
    }),
  });
  const cancel = idOf(a, "event", principal, "cancel");
  const move = idOf(a, "event", principal, "move");
  ok(a, overlaySet, { now: NOW, event: cancel, notes: "Papers due Friday" });
  ok(a, taskAdd, { now: NOW, title: "Send papers", event: cancel });
  ok(a, cardAdd, { now: NOW, event: cancel, template: ok(a, templateSave, { now: NOW, name: "Brief", fields: [] }) });
  ok(a, taskAdd, { now: NOW, title: "Book room", event: move });

  ok(a, importApply, {
    now: SYNC, principal, file: "Power Automate sync", diff: diff({
      added: [event("new", { subject: "Media interview", start: "2026-11-24T12:00:00Z", end: "2026-11-24T13:00:00Z" })],
      changed: [
        // Moved a day later, keeping its 90 minutes, onto Lunch's day and time.
        { before: stored(a, principal, "move"), after: event("move", { subject: "Budget check-in", start: "2026-12-01T12:00:00Z", end: "2026-12-01T13:30:00Z", sourceModified: "2026-11-22T09:00:00Z" }), fields: ["start", "end"], moved: true },
        { before: stored(a, principal, "people"), after: event("people", { subject: "Press call", start: "2026-12-02T10:00:00Z", end: "2026-12-02T11:00:00Z", location: "Board room", attendees: people(["Sam Lee", "declined"], ["Ana Cruz", "no response"]), sourceModified: "2026-11-22T09:00:00Z" }), fields: ["location", "attendees"], moved: false },
      ],
      gone: [stored(a, principal, "cancel")],
    }),
  });
  return { a, principal, ids: { cancel, move, people: idOf(a, "event", principal, "people"), added: idOf(a, "event", principal, "new") } };
}

describe("scheduleEntries", () => {
  test("one entry per sync, newest first, named by its source, with counts", async () => {
    const { a, principal } = await twoSyncs();
    const entries = entriesOf(a, principal);
    expect(entries.map((e) => [e.at, e.source, e.summary])).toEqual([
      [SYNC, "Outlook sync", "1 cancelled, 1 moved, 1 new, 1 changed"],
      [NOW, "Outlook sync", "4 new"],
    ]);
  });

  test("each change says what happened in plain words, cancellations first, each with the office's side", async () => {
    const { a, principal, ids } = await twoSyncs();
    const [latest] = entriesOf(a, principal);
    expect(latest!.changes).toEqual([
      { event: ids.cancel, kind: "gone", text: "Board meeting was cancelled (Tue 1 Dec, 10:00)", context: ["It had 1 prep card", "1 open task: Send papers", "It had notes"] },
      { event: ids.move, kind: "moved", text: "Budget check-in moved from Mon 30 Nov, 14:00 to Tue 1 Dec, 12:00", context: ["Clashes with Lunch", "1 open task: Book room"] },
      { event: ids.added, kind: "added", text: "New: Media interview, Tue 24 Nov, 12:00", context: ["Short notice"] },
      { event: ids.people, kind: "changed", text: "Press call (Wed 2 Dec, 10:00): place (Room 1 to Board room), Ana Cruz joined, Kai Brennan left, Sam Lee declined", context: [] },
    ]);
  });

  test("a move that changes the meeting's length names the new end time", async () => {
    const a = await oneDevice();
    const principal = ok(a, principalSave, { now: NOW, code: "PRINCIPAL-A", title: "Principal A" });
    ok(a, importApply, { now: NOW, principal, file: "f", diff: diff({ added: [event("e1", { subject: "Review" })] }) });
    const after = event("e1", { subject: "Review", start: "2026-11-30T16:00:00Z", end: "2026-11-30T18:00:00Z", sourceModified: "2026-11-22T09:00:00Z" });
    ok(a, importApply, { now: SYNC, principal, file: "f", diff: diff({ changed: [{ before: stored(a, principal, "e1"), after, fields: ["start", "end"], moved: true }] }) });
    expect(entriesOf(a, principal)[0]!.changes[0]!.text).toBe("Review moved from Mon 30 Nov, 14:00 to Mon 30 Nov, 16:00; end time (15:00 to 18:00)");
  });

  test("another principal's syncs are left out", async () => {
    const { a } = await twoSyncs();
    const other = ok(a, principalSave, { now: NOW, code: "PRINCIPAL-B", title: "Principal B" });
    expect(entriesOf(a, other)).toEqual([]);
  });
});

describe("schedule.markSeen", () => {
  test("records how far this user has read a principal's Schedule Update, and never moves back", async () => {
    const { a, principal } = await twoSyncs();
    const seen = () => byId(a, "seen", idOf(a, ...seenId("user-a", scheduleScope(principal))))?.at;
    ok(a, scheduleMarkSeen, { now: SYNC, principal, upTo: SYNC });
    expect(seen()).toBe(SYNC);
    ok(a, scheduleMarkSeen, { now: SYNC, principal, upTo: NOW });
    expect(seen()).toBe(SYNC);
  });

  test("refuses an unknown principal", async () => {
    const a = await oneDevice();
    fails(a, scheduleMarkSeen, { now: NOW, principal: "nobody", upTo: NOW });
  });
});
