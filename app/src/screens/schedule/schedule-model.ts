// Schedule Update: what each Outlook sync or import did to one principal's diary,
// newest first, in plain words, with the office's side of each change (its clash,
// prep cards, open tasks and notes) as things stand now. Read from the imports,
// the log rows each import wrote at the same instant, and the event history.
import type { RowOf } from "@trellis/framework";
import { clashes, clashesByEvent } from "@/domain/clashes";
import { formatDay, formatTime } from "@/domain/dates";

type Import = RowOf<"imports">;
type Log = RowOf<"log">;
type Event = RowOf<"events">;

export interface ScheduleInput {
  principal: string;
  imports: readonly Import[];
  log: readonly Log[];
  events: readonly Event[];
  overlays: readonly RowOf<"overlays">[];
  cards: readonly RowOf<"cards">[];
  tasks: readonly RowOf<"tasks">[];
  history: readonly RowOf<"eventHistory">[];
  zone: string;
}

export type ChangeKind = "gone" | "moved" | "added" | "changed" | "returned" | "other";

export interface ScheduleChange {
  /** The event, to open; "" for a change about no one meeting. */
  event: string;
  kind: ChangeKind;
  /** "Board meeting moved from Tue 8 Dec, 10:00 to Wed 9 Dec, 14:00" */
  text: string;
  /** The office's side, as things stand now: "Clash with Press call", "2 prep cards". */
  context: string[];
}

export interface ScheduleEntry {
  id: string;
  at: string;
  /** "Outlook sync", ".ics file", "CSV file", or "Import". */
  source: string;
  /** "2 moved, 1 cancelled, 3 new" */
  summary: string;
  changes: ScheduleChange[];
}

const SOURCES: Readonly<Record<string, string>> = { automate: "Outlook sync", ics: ".ics file", csv: "CSV file" };
const ORDER: readonly ChangeKind[] = ["gone", "moved", "added", "changed", "returned", "other"];
const SUMMARY_WORDS: Readonly<Record<ChangeKind, string>> = { gone: "cancelled", moved: "moved", added: "new", changed: "changed", returned: "back", other: "" };
/** What a changed field is called, for the fields worth naming. */
const FIELD_WORDS: Readonly<Record<string, string>> = {
  subject: "title", location: "place", end: "end time", allDay: "all day", showAs: "shown as", organizer: "organiser",
  categories: "categories", attendees: "attendees", body: "details", importance: "importance", sensitivity: "privacy",
  online: "online meeting", joinUrl: "joining link", response: "response",
};
/** A short notice: a new meeting this close to the sync. */
const SHORT_NOTICE_MS = 2 * 86_400_000;

const when = (event: Event | undefined, zone: string): string => {
  if (!event?.start) return "";
  return event.allDay ? `${formatDay(event.start, zone)}, all day` : `${formatDay(event.start, zone)}, ${formatTime(event.start, zone)}`;
};
const at = (iso: string, zone: string): string => (iso ? `${formatDay(iso, zone)}, ${formatTime(iso, zone)}` : "");
const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/** The kind a log row tells, in the screen's terms. */
function kindOf(row: Log): ChangeKind {
  const kind = row.kind ?? "";
  return kind === "gone" || kind === "moved" || kind === "added" || kind === "changed" || kind === "returned" ? kind : "other";
}

interface Person { name?: string; address?: string; response?: string }
const RESPONSE_WORDS: Readonly<Record<string, string>> = { accepted: "accepted", declined: "declined", tentative: "said maybe", "no response": "has not replied", delegated: "delegated" };

const people = (json: string | undefined): Person[] => {
  try {
    const value: unknown = JSON.parse(json || "[]");
    return Array.isArray(value) ? (value as Person[]) : [];
  } catch {
    return [];
  }
};

/** Who joined, left or replied, from an attendees change: "Sam Lee joined, Kai Brennan declined". */
function attendeeText(from: string | undefined, to: string | undefined): string {
  const key = (p: Person) => (p.address || p.name || "").toLowerCase();
  const name = (p: Person) => p.name || p.address || "someone";
  const before = new Map(people(from).map((p) => [key(p), p] as const));
  const after = new Map(people(to).map((p) => [key(p), p] as const));
  const parts = [
    ...[...after].filter(([k]) => !before.has(k)).map(([, p]) => `${name(p)} joined`),
    ...[...before].filter(([k]) => !after.has(k)).map(([, p]) => `${name(p)} left`),
    ...[...after].filter(([k, p]) => before.has(k) && before.get(k)?.response !== p.response && RESPONSE_WORDS[p.response ?? ""])
      .map(([, p]) => `${name(p)} ${RESPONSE_WORDS[p.response ?? ""]}`),
  ];
  return parts.join(", ");
}

/**
 * What changed on an event in this import, from its history, in words: "place (Room 4 to Board room), Sam Lee joined".
 * `moved` leaves out the end time when the meeting kept its length, since it moved with the start.
 */
function fieldText(rows: readonly RowOf<"eventHistory">[], zone: string, moved?: { from: string; to: string }): string {
  const named = rows.filter((r) => FIELD_WORDS[r.field ?? ""] !== undefined && r.field !== "start");
  const parts = named.map((r) => {
    const word = FIELD_WORDS[r.field ?? ""] ?? "";
    if (r.field === "end") {
      const sameLength = moved && Date.parse(r.to ?? "") - Date.parse(moved.to) === Date.parse(r.from ?? "") - Date.parse(moved.from);
      return sameLength ? "" : `${word} (${formatTime(r.from ?? "", zone)} to ${formatTime(r.to ?? "", zone)})`;
    }
    if (r.field === "attendees") return attendeeText(r.from, r.to);
    if ((r.field === "subject" || r.field === "location") && (r.from || r.to)) return `${word} (${r.from || "none"} to ${r.to || "none"})`;
    return `${word} changed`;
  });
  return [...new Set(parts.filter(Boolean))].join(", ");
}

export function scheduleEntries(input: ScheduleInput): ScheduleEntry[] {
  const { principal, zone } = input;
  const events = new Map(input.events.map((e) => [e.id, e] as const));
  const overlay = new Map(input.overlays.filter((o) => !o._deleted).map((o) => [o.event ?? "", o] as const));
  const clash = clashesByEvent(clashes(input.events.filter((e) => !e._deleted && e.principal === principal), input.overlays, zone));
  const cards = (id: string) => input.cards.filter((c) => !c._deleted && c.event === id).length;
  const openTasks = (id: string) => input.tasks.filter((t) => !t._deleted && t.event === id && t.done !== true);
  const historyOf = (id: string, importId: string) => input.history.filter((h) => !h._deleted && h.event === id && h.importId === importId);

  const context = (id: string, kind: ChangeKind, importAt: string): string[] => {
    const event = events.get(id);
    const out: string[] = [];
    if (kind === "added" && event?.start && Date.parse(event.start) - Date.parse(importAt) < SHORT_NOTICE_MS && Date.parse(event.start) >= Date.parse(importAt)) out.push("Short notice");
    const found = kind === "gone" ? undefined : clash.get(id);
    if (found) out.push(`Clashes with ${found.with.map((other) => events.get(other)?.subject || "another meeting").join(", ")}`);
    const n = cards(id);
    if (n > 0) out.push(kind === "gone" ? `It had ${plural(n, "prep card")}` : plural(n, "prep card"));
    const tasks = openTasks(id);
    if (tasks.length > 0) out.push(`${plural(tasks.length, "open task")}: ${tasks.map((t) => t.title).join(", ")}`);
    if (overlay.get(id)?.notes?.trim()) out.push(kind === "gone" ? "It had notes" : "Has notes");
    return out;
  };

  const text = (row: Log, kind: ChangeKind, importId: string): string => {
    const event = events.get(row.event ?? "");
    const title = event?.subject || "A meeting";
    if (kind === "gone") return `${title} was cancelled (${at(row.from || event?.start || "", zone)})`;
    if (kind === "moved") {
      const also = fieldText(historyOf(row.event ?? "", importId), zone, { from: row.from ?? "", to: row.to ?? "" });
      return `${title} moved from ${at(row.from ?? "", zone)} to ${at(row.to ?? "", zone)}${also ? `; ${also}` : ""}`;
    }
    if (kind === "added") return `New: ${title}, ${when(event, zone)}`;
    if (kind === "returned") return `${title} is back in the diary, ${when(event, zone)}`;
    if (kind === "changed") {
      const what = fieldText(historyOf(row.event ?? "", importId), zone);
      return `${title} (${when(event, zone)}): ${what || "details changed in Outlook"}`;
    }
    return row.note || title;
  };

  const logAt = new Map<string, Log[]>();
  for (const row of input.log) {
    if (row._deleted || row.principal !== principal || row.area === "import") continue;
    logAt.set(row.at ?? "", [...(logAt.get(row.at ?? "") ?? []), row]);
  }

  return input.imports
    .filter((i) => !i._deleted && i.principal === principal)
    .sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""))
    .map((i) => {
      const rows = logAt.get(i.at ?? "") ?? [];
      const changes = rows
        .map((row): ScheduleChange => {
          const kind = kindOf(row);
          return { event: row.event ?? "", kind, text: text(row, kind, i.id), context: row.event ? context(row.event, kind, i.at ?? "") : [] };
        })
        .sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || (events.get(a.event)?.start ?? "").localeCompare(events.get(b.event)?.start ?? ""));
      const counts = ORDER.filter((k) => k !== "other").map((k) => [k, changes.filter((c) => c.kind === k).length] as const).filter(([, n]) => n > 0);
      const summary = counts.map(([k, n]) => `${n} ${SUMMARY_WORDS[k]}`).join(", ") || "No changes to meetings";
      return { id: i.id, at: i.at ?? "", source: SOURCES[i.source ?? ""] ?? "Import", summary, changes };
    });
}
