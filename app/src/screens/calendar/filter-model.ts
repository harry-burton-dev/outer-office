// The diary's filter: options in groups. Options in one group widen what shows
// (a hold or a hard clash); groups narrow each other (P1 and online). With
// nothing chosen, everything shows.
import type { ClashSeverity } from "@/domain/clashes";
import { ONLINE } from "@/domain/lenses";

export type FilterGroup = "status" | "priority" | "tags" | "place" | "prep";
export const FILTER_GROUPS: readonly { group: FilterGroup; label: string }[] = [
  { group: "status", label: "Status" },
  { group: "priority", label: "Priority" },
  { group: "tags", label: "Tags" },
  { group: "place", label: "Place" },
  { group: "prep", label: "Prep" },
];

export type Place = "inPerson" | "online" | "none";

/** What the filter knows about one meeting. */
export interface FilterFacts {
  clash?: ClashSeverity;
  hold: boolean;
  routine: boolean;
  /** A proposal, or a meeting with one. */
  proposal: boolean;
  quiet: boolean;
  /** 1 to 4; 4 is none set. */
  priority: number;
  tags: readonly string[];
  place: Place;
  prepNeeded: boolean;
  cardsIncomplete: boolean;
}

export interface FilterOption {
  key: string;
  group: FilterGroup;
  label: string;
  test(facts: FilterFacts): boolean;
}

export const placeOf = (location: string | undefined): Place =>
  !location?.trim() ? "none" : ONLINE.test(location) ? "online" : "inPerson";

const STATUS: readonly FilterOption[] = [
  { key: "status:hard", group: "status", label: "Clashes", test: (f) => f.clash === "hard" },
  { key: "status:soft", group: "status", label: "Soft clashes", test: (f) => f.clash === "soft" },
  { key: "status:away", group: "status", label: "Clashes with time away", test: (f) => f.clash === "away" },
  { key: "status:hold", group: "status", label: "Holds", test: (f) => f.hold },
  { key: "status:firm", group: "status", label: "Firm", test: (f) => !f.hold && !f.routine },
  { key: "status:routine", group: "status", label: "Routine blocks", test: (f) => f.routine },
  { key: "status:proposal", group: "status", label: "Proposals", test: (f) => f.proposal },
  { key: "status:quiet", group: "status", label: "Quiet", test: (f) => f.quiet },
];

const PRIORITY: readonly FilterOption[] = [
  ...[1, 2, 3].map((p): FilterOption => ({ key: `priority:${p}`, group: "priority", label: `P${p}`, test: (f) => f.priority === p })),
  { key: "priority:none", group: "priority", label: "None set", test: (f) => f.priority >= 4 },
];

const PLACE: readonly FilterOption[] = [
  { key: "place:inPerson", group: "place", label: "In person", test: (f) => f.place === "inPerson" },
  { key: "place:online", group: "place", label: "Online", test: (f) => f.place === "online" },
  { key: "place:none", group: "place", label: "No place", test: (f) => f.place === "none" },
];

const PREP: readonly FilterOption[] = [
  { key: "prep:needed", group: "prep", label: "Prep needed", test: (f) => f.prepNeeded },
  { key: "prep:cards", group: "prep", label: "Cards to finish", test: (f) => f.cardsIncomplete },
];

/** Every option, with one per tag. */
export function filterOptions(tags: readonly { id: string; name?: string }[]): FilterOption[] {
  const byTag = tags.map((t): FilterOption => ({ key: `tag:${t.id}`, group: "tags", label: t.name || "Untitled tag", test: (f) => f.tags.includes(t.id) }));
  const untagged: FilterOption = { key: "tag:none", group: "tags", label: "Untagged", test: (f) => f.tags.length === 0 };
  return [...STATUS, ...PRIORITY, ...byTag, untagged, ...PLACE, ...PREP];
}

/** Whether a meeting shows under the chosen options. */
export function matches(facts: FilterFacts, chosen: ReadonlySet<string>, options: readonly FilterOption[]): boolean {
  const groups = new Map<FilterGroup, FilterOption[]>();
  for (const option of options) {
    if (!chosen.has(option.key)) continue;
    groups.set(option.group, [...(groups.get(option.group) ?? []), option]);
  }
  return [...groups.values()].every((group) => group.some((option) => option.test(facts)));
}
