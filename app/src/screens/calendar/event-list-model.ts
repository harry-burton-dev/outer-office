// The Calendar's list view: the chosen principal's events as rows, with the
// office's side of each (clash, prep cards, open tasks, notes), filtered and sorted.
import type { RowOf } from "@trellis/framework";
import { clashes, clashesByEvent } from "@/domain/clashes";
import { titleOf } from "@/domain/selectors";

type Event = RowOf<"events">;

export type When = "upcoming" | "past" | "all";
export const WHENS: readonly { value: When; label: string }[] = [
  { value: "upcoming", label: "Upcoming" },
  { value: "past", label: "Past" },
  { value: "all", label: "All dates" },
];

export type Show = "all" | "clashes" | "prep" | "tasks" | "flagged" | "moved" | "cancelled";
export const SHOWS: readonly { value: Show; label: string }[] = [
  { value: "all", label: "All meetings" },
  { value: "clashes", label: "Clashes" },
  { value: "prep", label: "With prep cards" },
  { value: "tasks", label: "With open tasks" },
  { value: "flagged", label: "Flagged" },
  { value: "moved", label: "Moved" },
  { value: "cancelled", label: "Cancelled or archived" },
];

export type Sort = "soonest" | "latest" | "title" | "changed";
export const SORTS: readonly { value: Sort; label: string }[] = [
  { value: "soonest", label: "Soonest first" },
  { value: "latest", label: "Latest first" },
  { value: "title", label: "Title A to Z" },
  { value: "changed", label: "Changed in Outlook" },
];

export interface ListInput {
  principal: string;
  events: readonly Event[];
  overlays: readonly RowOf<"overlays">[];
  cards: readonly RowOf<"cards">[];
  tasks: readonly RowOf<"tasks">[];
  zone: string;
}

export interface ListRow {
  id: string;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  location: string;
  /** Subjects of the meetings it clashes with; empty for none. */
  clashesWith: string[];
  prepCards: number;
  openTasks: number;
  notes: boolean;
  flagged: boolean;
  moved: boolean;
  /** Gone from Outlook, or archived by the office. */
  cancelled: boolean;
  changed: string;
}

export interface ListFilter {
  search: string;
  when: When;
  show: Show;
  sort: Sort;
}

export const DEFAULT_FILTER: ListFilter = { search: "", when: "upcoming", show: "all", sort: "soonest" };

/** Every event of the principal's, as a row with the office's side. */
export function listRows(input: ListInput): ListRow[] {
  const mine = input.events.filter((e) => !e._deleted && e.principal === input.principal && e.start);
  const overlay = new Map(input.overlays.filter((o) => !o._deleted).map((o) => [o.event ?? "", o] as const));
  const cancelled = (e: Event) => e.gone === true || Boolean(overlay.get(e.id)?.archived);
  const clash = clashesByEvent(clashes(mine.filter((e) => !cancelled(e)), input.overlays, input.zone));
  const byId = new Map(mine.map((e) => [e.id, e] as const));
  const count = <T extends { event?: string; _deleted?: boolean }>(rows: readonly T[], keep: (r: T) => boolean = () => true) => {
    const n = new Map<string, number>();
    for (const r of rows) if (!r._deleted && r.event && keep(r)) n.set(r.event, (n.get(r.event) ?? 0) + 1);
    return n;
  };
  const cards = count(input.cards);
  const tasks = count(input.tasks, (t) => t.done !== true);
  return mine.map((e) => ({
    id: e.id,
    title: titleOf(e),
    start: e.start ?? "",
    end: e.end ?? "",
    allDay: e.allDay === true,
    location: e.masked === true ? "" : e.location ?? "",
    clashesWith: (clash.get(e.id)?.with ?? []).map((other) => (byId.get(other) ? titleOf(byId.get(other)!) : "another meeting")),
    prepCards: cards.get(e.id) ?? 0,
    openTasks: tasks.get(e.id) ?? 0,
    notes: Boolean(overlay.get(e.id)?.notes?.trim()),
    flagged: overlay.get(e.id)?.flagged === true,
    moved: (e.moves ?? 0) > 0,
    cancelled: cancelled(e),
    changed: e.sourceModified ?? "",
  }));
}

const SHOW_TEST: Record<Show, (r: ListRow) => boolean> = {
  all: (r) => !r.cancelled,
  clashes: (r) => !r.cancelled && r.clashesWith.length > 0,
  prep: (r) => !r.cancelled && r.prepCards > 0,
  tasks: (r) => !r.cancelled && r.openTasks > 0,
  flagged: (r) => !r.cancelled && r.flagged,
  moved: (r) => !r.cancelled && r.moved,
  cancelled: (r) => r.cancelled,
};

const SORT_BY: Record<Sort, (a: ListRow, b: ListRow) => number> = {
  soonest: (a, b) => Date.parse(a.start) - Date.parse(b.start),
  latest: (a, b) => Date.parse(b.start) - Date.parse(a.start),
  title: (a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: "base" }) || a.start.localeCompare(b.start),
  changed: (a, b) => b.changed.localeCompare(a.changed) || a.start.localeCompare(b.start),
};

/** The rows the filter keeps, in its order. Upcoming means not yet ended; search matches title or place. */
export function filterRows(rows: readonly ListRow[], filter: ListFilter, now: string): ListRow[] {
  const words = filter.search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const at = Date.parse(now);
  const when = (r: ListRow) => filter.when === "all" || (Date.parse(r.end || r.start) >= at) === (filter.when === "upcoming");
  const matches = (r: ListRow) => words.every((w) => `${r.title} ${r.location}`.toLowerCase().includes(w));
  return rows.filter((r) => when(r) && SHOW_TEST[filter.show](r) && matches(r)).sort(SORT_BY[filter.sort]);
}
