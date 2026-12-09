// The diary itself: the calendar with its lens, layers and right-click menu.
// Live is the diary as Outlook has it; up is Proposed (moves and new meetings
// not yet in Outlook), down is the graveyard (gone from Outlook, or archived).
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useRecords } from "@trellis/framework";
import { PlusIcon } from "lucide-react";
import { collisions, lanes, splitDays, type Lane } from "@/domain/lanes";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { DiaryCalendar } from "@/calendar/diary-calendar";
import type { DiaryEvent, DiaryView } from "@/calendar/diary-model";
import { Button } from "@/components/ui/button";
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuLabel, ContextMenuSeparator, ContextMenuTrigger } from "@/components/ui/context-menu";
import { Dialog } from "@/components/ui/dialog";
import { useApp } from "@/app/app-state";
import { useOffice } from "@/app/frame-data";
import { formatDay, formatTime } from "@/domain/dates";
import { titleOf } from "@/domain/selectors";
import { commands } from "@/domain/commands";
import { ARCHIVE_REASONS } from "@/domain/commands/overlay";
import type { NewMeeting } from "@/domain/commands/proposals";
import { lensById } from "@/domain/lenses";
import { TagMenu } from "@/tags/tag-menu";
import { useRun } from "../tasks/use-run";
import { DEFAULT_DAY_END, DEFAULT_DAY_START, diaryData, eventIdOf, newId, proposalIdOf, type EventFace, type Layer, type Proposal } from "./calendar-data";
import { useChrome } from "./chrome";
import { CLASH_LABELS, EventFaceView, fillOf, isRoutine, type CardShape, type TitleLines } from "./event-face";
import type { SchemeId } from "@/domain/schemes";
import { cardFieldsOf, cardsOn, isComplete, progressOf, valuesOf } from "@/domain/cards";
import { LayerSwitch } from "./layer-switch";
import { LensMenu } from "./lens-menu";
import { useDiaryDate } from "./week-views";
import { MoveDialog, proposedRows, type MoveTarget } from "./move-dialog";
import { ProposeDialog } from "./propose-dialog";
import { FilterMenu } from "./filter-menu";
import { filterOptions, matches, placeOf, type FilterFacts } from "./filter-model";
import { HoverCard, hoverLines } from "./hover-card";
import { DaySummaryView } from "./day-summary-view";
import { clashes, clashesByEvent, overlaysByEvent } from "@/domain/clashes";
import { daySummary } from "@/domain/day-summary";

/** What fills a meeting: the right-click target over all of it, a lens's fill, a ghost's dashes or the slider's veil. */
function Entry({ face, shapes, time, timeZone, lines, more, scheme }: { face: EventFace; shapes?: readonly CardShape[]; time?: string; timeZone?: string; lines?: TitleLines; more?: ReactNode; scheme: SchemeId }) {
  const cover = face.ghost
    ? { className: "absolute inset-0 rounded-[inherit] border border-dashed border-foreground/40 bg-background/80 [background-image:repeating-linear-gradient(135deg,transparent_0_6px,color-mix(in_srgb,var(--foreground)_5%,transparent)_6px_7px)]" }
    : face.veil
      ? { className: "absolute inset-0", style: { background: `color-mix(in srgb, var(--background) ${Math.round(face.veil * 100)}%, transparent)` } }
      : face.lensFill
        ? { className: "absolute inset-0", style: { background: face.lensFill } }
        : (({ className, style, tone }) => ({ className: `absolute inset-0 ${className}`, style, "data-tone": tone }))(fillOf(face, scheme));
  return (
    <div className="min-w-0 pl-2" data-ghost={face.ghost ? "" : undefined}>
      <span aria-hidden {...cover} />
      {/* Rack focus: no colour stripe; the tone carries the weight, and tags show as dots. Ghosts, veils and lenses keep it. */}
      {(face.ghost || face.veil || face.lensFill) && <span aria-hidden className="absolute inset-y-1 left-1 w-[3px] rounded-full bg-(--fc-event-color)" />}
      <div className={face.ghost ? "relative min-w-0 text-muted-foreground" : "relative min-w-0"} style={face.veil ? { opacity: 1 - face.veil * 0.8 } : undefined}>
        <EventFaceView face={face} shapes={shapes} time={time} timeZone={timeZone} lines={lines} scheme={scheme} />
        {more}
      </div>
    </div>
  );
}

/** A side-lane entry's "+N more": the meetings collapsed under it, each opening its own panel. */
function MoreMenu({ more, onOpen }: { more: readonly { id: string; title: string }[]; onOpen(id: string): void }) {
  if (more.length === 0) return null;
  const stop = (e: { stopPropagation(): void }) => e.stopPropagation();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<button type="button" className="relative mt-0.5 w-fit whitespace-nowrap border border-foreground/30 bg-background px-1 text-xs hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring" onClick={stop} onPointerDown={stop} data-more="" />}
      >
        +{more.length} more
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {more.map((m) => <DropdownMenuItem key={m.id} onClick={() => onOpen(m.id)}>{m.title}</DropdownMenuItem>)}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * The Overview's "+N Clashes": the meetings collapsed under this one. A click opens
 * them in a drawer inside the block (index.css lets it spill out); each opens its panel.
 */
function ClashDrawer({ more, onOpen }: { more: readonly { id: string; title: string; time: string }[]; onOpen(id: string): void }) {
  const [open, setOpen] = useState(false);
  if (more.length === 0) return null;
  const stop = (e: { stopPropagation(): void }) => e.stopPropagation();
  return (
    <div className="relative mt-0.5" data-drawer-open={open ? "" : undefined}>
      <button type="button" aria-expanded={open} onPointerDown={stop} onClick={(e) => { stop(e); setOpen(!open); }} data-clash-drawer="" data-no-open=""
        className="w-fit whitespace-nowrap bg-destructive px-1 text-xs font-medium text-destructive-foreground focus-visible:outline-2 focus-visible:outline-ring">
        +{more.length} Clash{more.length === 1 ? "" : "es"}
      </button>
      {open && (
        <ul className="mt-0.5 flex flex-col border bg-background shadow-sm">
          {more.map((m) => (
            <li key={m.id}>
              <button type="button" data-no-open="" onPointerDown={stop} onClick={(e) => { stop(e); onOpen(m.id); }} className="w-full whitespace-nowrap px-1 text-left text-xs hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring">
                <span className="tabular-nums text-muted-foreground">{m.time}</span> {m.title}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** How strongly the live diary shows behind the proposals. */
function LiveAlpha({ value, onChange }: { value: number; onChange(value: number): void }) {
  return (
    <label className="flex items-center gap-2 text-xs text-muted-foreground">
      Live
      <input type="range" min={0} max={100} value={Math.round(value * 100)} onChange={(e) => onChange(Number(e.target.value) / 100)} aria-label="How strongly the live diary shows" className="w-24 accent-primary" />
    </label>
  );
}

type Dialogs = { kind: "move"; target: MoveTarget; suggest?: boolean } | { kind: "propose"; day: string; editing?: Proposal } | null;

/** The last drag or keyboard move, so Ctrl+Z can take it back: the entry, what it was called, where it went, and the proposal it replaced. */
interface LastMove {
  entry: string;
  title: string;
  start: string;
  before?: { start: string; end: string };
  /** A group move's linked engagements, each with the proposal it replaced. */
  children?: ReadonlyArray<{ event: string; before?: { start: string; end: string } }>;
}

const sameInstant = (a: string | undefined, b: string): boolean => a !== undefined && Date.parse(a) === Date.parse(b);

/** True when the keyboard is in a text field, where Ctrl+Z undoes typing. */
const typing = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

/** `overview`: anchors hold the meetings inside them, and three or more in a half hour collapse into "+N Clashes". */
export function Diary({ principalId, overview = false }: { principalId: string; overview?: boolean }) {
  const { timezone, today, now, isViewer, openPanel, go, scheme, lensId, setLensId } = useApp();
  const chrome = useChrome();
  const office = useOffice();
  const events = useRecords("events");
  const overlays = useRecords("overlays");
  const tags = useRecords("tags");
  const proposals = useRecords("proposals");
  const cards = useRecords("cards");
  const templates = useRecords("templates");
  const shapesOf = useMemo(() => {
    const byId = new Map(templates.filter((t) => !t._deleted).map((t) => [t.id, t]));
    return (eventId: string): CardShape[] => cardsOn(cards, eventId).map((c) => {
      const t = byId.get(c.template ?? "");
      return { id: c.id, shape: t?.shape, complete: isComplete(progressOf(cardFieldsOf(c, t), valuesOf(c.values))) };
    });
  }, [cards, templates]);
  const [view, setView] = useState<DiaryView>("week");
  const [date, setDate] = useDiaryDate();
  const [layer, setLayer] = useState<Layer>("live");
  const [liveAlpha, setLiveAlpha] = useState(0.35);
  const [dialog, setDialog] = useState<Dialogs>(null);
  const withdraw = useRun(commands.proposalWithdraw);
  const drop = useRun(commands.proposalDrop);
  const archive = useRun(commands.overlaySet);
  const move = useRun(commands.proposalMove);
  const moveGroup = useRun(commands.proposalMoveGroup);
  const renew = useRun(commands.proposalNew);
  const suggest = useRun(commands.suggestionMake);
  const take = useRun(commands.suggestionTake);
  const dismiss = useRun(commands.suggestionDismiss);
  const suggestions = useRecords("suggestions");
  const [lastMove, setLastMove] = useState<LastMove | null>(null);
  const [filter, setFilter] = useState<ReadonlySet<string>>(new Set());
  /** The entry with keyboard focus, whose hover card follows it. Hover itself is each card's own state. */
  const [cardFor, setCardFor] = useState<string | undefined>(undefined);
  const [lastSuggestion, setLastSuggestion] = useState<{ title: string; start: string } | null>(null);
  // Switching principal keeps the day, view, lens, layer and filter, but not the last
  // principal's Undo, status lines, open dialog or focused card.
  const [shownFor, setShownFor] = useState(principalId);
  if (shownFor !== principalId) {
    setShownFor(principalId);
    setLastMove(null);
    setLastSuggestion(null);
    setDialog(null);
    setCardFor(undefined);
  }

  // Only a lens reads the clock, so without one the minute tick leaves the diary alone.
  const lensNow = lensId ? now : null;
  const data = useMemo(() => {
    const lens = lensById(lensId);
    const suggested = new Set(suggestions.filter((x) => !x._deleted && x.state === "open").map((x) => x.event ?? ""));
    return diaryData(events, overlays, principalId, tags, lens && lensNow !== null ? { lens, now: new Date(lensNow) } : undefined, { layer, proposals, liveAlpha, suggested }, timezone, overview);
  }, [events, overlays, principalId, tags, lensId, lensNow, layer, proposals, liveAlpha, timezone, suggestions, overview]);

  // Two-lane days: Primary on the left, Holds / Clashes / Fringe on the right (domain/lanes.ts).
  const dayStart = office?.dayStart || DEFAULT_DAY_START;
  const dayEnd = office?.dayEnd || DEFAULT_DAY_END;
  const laneEntries = useMemo(
    () => data.events.map((e) => ({ id: e.id, start: e.start, end: e.end, allDay: e.allDay, hold: data.faces.get(e.id)?.hold === true })),
    [data],
  );
  // The Overview draws no lanes: it collapses crowded half hours instead.
  const laneOf = useMemo(() => (overview ? new Map<string, Lane>() : lanes(laneEntries, timezone, dayStart, dayEnd)), [overview, laneEntries, timezone, dayStart, dayEnd]);
  const collapsed = useMemo(() => (overview ? collisions(laneEntries) : undefined), [overview, laneEntries]);
  const split = useMemo(() => [...splitDays(laneEntries, laneOf, timezone)], [laneEntries, laneOf, timezone]);
  const shownEvents = useMemo(
    () => data.events.flatMap((e) => {
      const lane = laneOf.get(e.id);
      if (lane?.lane === "hidden" || collapsed?.under.has(e.id)) return [];
      if (!lane) return [e];
      return [{ ...e, lane: lane.lane === "primary" ? ("primary" as const) : { col: lane.col, cols: lane.cols } }];
    }),
    [data, laneOf, collapsed],
  );
  /** The meetings collapsed into an entry's "+N Clashes" in the Overview. */
  const clashesUnder = (entryId: string) => (collapsed?.more.get(entryId) ?? []).map((id) => {
    const e = data.events.find((x) => x.id === id);
    return { id, title: data.faces.get(id)?.title ?? "Meeting", time: e ? `${formatTime(e.start, timezone)}–${formatTime(e.end, timezone)}` : "" };
  });
  /** The entries collapsed into a side-lane entry's "+N more", as id and title. */
  const moreOf = (entryId: string): { id: string; title: string }[] => {
    const lane = laneOf.get(entryId);
    return lane?.lane === "side" ? lane.more.map((id) => ({ id, title: data.faces.get(id)?.title ?? "Meeting" })) : [];
  };

  // The day summary reads the live diary, whichever layer is shown (5.4).
  const liveClashes = useMemo(() => clashes(events.filter((e) => e.principal === principalId), overlays, timezone), [events, overlays, principalId, timezone]);
  const renderDayHeader = (day: string) => (
    <DaySummaryView summary={daySummary({
      date: day, zone: timezone, principal: principalId, events, overlays, clashes: liveClashes,
      dayStart: office?.dayStart || DEFAULT_DAY_START, dayEnd: office?.dayEnd || DEFAULT_DAY_END,
      longRunHours: office?.longRunHours, placeChangeMinutes: office?.placeChangeMinutes,
    })} onClashes={() => { setDate(day); go("triage"); }} />
  );

  // Lookups by id, built once per data change rather than scanned for each entry.
  const lookup = useMemo(() => {
    const proposalById = new Map<string, Proposal>();
    const moveOf = new Map<string, Proposal>();
    for (const p of proposals) {
      if (p._deleted) continue;
      if (!proposalById.has(p.id)) proposalById.set(p.id, p);
      if (p.kind !== "new" && !moveOf.has(p.event ?? "")) moveOf.set(p.event ?? "", p);
    }
    const suggestionsOf = new Map<string, (typeof suggestions)[number][]>();
    for (const s of suggestions) if (!s._deleted && s.state === "open") suggestionsOf.set(s.event ?? "", [...(suggestionsOf.get(s.event ?? "") ?? []), s]);
    return { overlayOf: overlaysByEvent(overlays), proposalById, moveOf, suggestionsOf };
  }, [overlays, proposals, suggestions]);
  const overlayOf = (id: string) => lookup.overlayOf.get(id);
  const quietOf = (id: string) => overlayOf(id)?.quiet === true;
  const priorityOf = (id: string) => overlayOf(id)?.priority ?? 4;

  const proposalById = (id: string) => lookup.proposalById.get(id);
  /** The live proposal to move an engagement, if any. */
  const moveOf = (id: string) => lookup.moveOf.get(id);
  const editNew = (pid: string) => {
    const editing = proposalById(pid);
    if (editing) setDialog({ kind: "propose", day: date, editing });
  };

  const renderEvent = (event: DiaryEvent, timeText: string) => {
    const face = data.faces.get(event.id);
    if (!face) return undefined;
    // Only a meeting tall enough for a second line shows its times.
    const minutes = (Date.parse(event.end) - Date.parse(event.start)) / 60_000;
    const time = !event.allDay && minutes >= 60 ? timeText : undefined;
    // A title wraps onto as many lines as the meeting's height has room for (an hour is at least 80px);
    // a side-lane tile is too narrow to wrap whole words, so it keeps to one line and an ellipsis.
    const side = typeof event.lane === "object";
    const lines: TitleLines = event.allDay || side || minutes < 30 ? 1 : minutes < 90 ? 2 : 3;
    const pid = proposalIdOf(event.id);
    if (pid !== undefined) {
      // A proposed new meeting: no tags or panel until it is in Outlook.
      return (
        <ContextMenu>
          <ContextMenuTrigger render={<div className="min-w-0"><Entry face={face} time={time} lines={lines} scheme={scheme} /></div>} />
          {!isViewer && (
            <ContextMenuContent>
              <ContextMenuItem onClick={() => editNew(pid)}>Change…</ContextMenuItem>
              <ContextMenuItem onClick={() => drop.run({ id: pid })}>Withdraw the proposal</ContextMenuItem>
            </ContextMenuContent>
          )}
        </ContextMenu>
      );
    }
    const id = eventIdOf(event.id);
    const open = () => openPanel({ kind: "engagement", id });
    // A ghost moves the real entry; on the live layer the real entry is the ghost, so it moves from the proposed time.
    const proposal = moveOf(id);
    const from = proposal?.start && proposal.end ? { start: proposal.start, end: proposal.end } : { start: event.start, end: event.end };
    const openSuggestions = lookup.suggestionsOf.get(id) ?? [];
    const shapes = shapesOf(id);
    const actions = isViewer ? (
      layer !== "graveyard" && canMove(event.id) && <ContextMenuItem onClick={() => setDialog({ kind: "move", target: { id, title: face.title, ...from }, suggest: true })}>Suggest a move…</ContextMenuItem>
    ) : layer === "graveyard" ? (
      face.archived && <ContextMenuItem onClick={() => archive.run({ event: id, archived: false })}>Bring back from the archive</ContextMenuItem>
    ) : (
      <>
        <ContextMenuItem onClick={() => setDialog({ kind: "move", target: { id, title: face.title, ...from } })}>Move…</ContextMenuItem>
        {face.proposed && <ContextMenuItem onClick={() => withdraw.run({ event: id })}>Withdraw the proposal</ContextMenuItem>}
        {openSuggestions.length > 0 && <ContextMenuSeparator />}
        {openSuggestions.map((s) => (
          <div key={s.id} data-suggestion={s.id}>
            <ContextMenuLabel>Suggested: {suggestionLabel(s)}</ContextMenuLabel>
            <ContextMenuItem onClick={() => take.run({ id: s.id })}>Take the suggestion</ContextMenuItem>
            <ContextMenuItem onClick={() => dismiss.run({ id: s.id })}>Dismiss it</ContextMenuItem>
          </div>
        ))}
        <ContextMenuSeparator />
        <ContextMenuItem onClick={() => archive.run({ event: id, quiet: !quietOf(id) })}>{quietOf(id) ? "Not quiet" : "Quiet: never clashes"}</ContextMenuItem>
        <ContextMenuLabel>Priority</ContextMenuLabel>
        {[1, 2, 3, 4].map((p) => (
          <ContextMenuItem key={p} onClick={() => archive.run({ event: id, priority: p })}>{`P${p}${p === 4 ? " (none)" : ""}${priorityOf(id) === p ? " ✓" : ""}`}</ContextMenuItem>
        ))}
        <ContextMenuSeparator />
        <ContextMenuLabel>Archive as</ContextMenuLabel>
        {ARCHIVE_REASONS.map((r) => (
          <ContextMenuItem key={r.value} onClick={() => archive.run({ event: id, archived: true, archiveReason: r.value })}>{r.label}</ContextMenuItem>
        ))}
      </>
    );
    return (
      <TagMenu target="event" id={id} own={face.ownTags} onOpen={open} actions={actions}>
        <div className="min-w-0">
          <HoverCard lines={() => hoverLines(face, drawnAt(id, event), events, shapes, timezone)} focused={cardFor === event.id}>
            <div className="min-w-0"><Entry face={face} shapes={shapes} time={time} timeZone={timezone} lines={lines} scheme={scheme} more={overview ? <ClashDrawer more={clashesUnder(event.id)} onOpen={onEventClick} /> : <MoreMenu more={moreOf(event.id)} onOpen={onEventClick} />} /></div>
          </HoverCard>
        </div>
      </TagMenu>
    );
  };

  const onEventClick = (entryId: string) => {
    const pid = proposalIdOf(entryId);
    if (pid !== undefined) return isViewer ? undefined : editNew(pid);
    openPanel({ kind: "engagement", id: eventIdOf(entryId) });
  };

  const eventById = useMemo(() => new Map(events.filter((e) => !e._deleted).map((e) => [e.id, e])), [events]);

  /** What a suggestion would do, in words. */
  const suggestionLabel = (s: (typeof suggestions)[number]): string => {
    if (s.kind === "move") return `move to ${formatDay(s.start ?? "", timezone)}, ${formatTime(s.start ?? "", timezone)}`;
    if (s.kind === "quiet") return "set it quiet";
    if (s.kind === "link") return `link it under ${eventById.get(s.parent ?? "")?.subject || "another engagement"}`;
    return `add the note "${s.note ?? ""}"`;
  };

  /** An engagement that isn't masked, gone, archived or all-day can be moved, and so can a proposal (not by a viewer); a ghost can't. */
  const canMove = useCallback((entryId: string): boolean => {
    if (layer === "graveyard") return false;
    const face = data.faces.get(entryId);
    if (!face || face.archived) return false;
    const pid = proposalIdOf(entryId);
    if (pid !== undefined) return !isViewer && lookup.proposalById.has(pid) && !lookup.proposalById.get(pid)?.allDay;
    if (layer === "proposed" && face.ghost) return false;
    const event = eventById.get(eventIdOf(entryId));
    return event !== undefined && event.masked !== true && event.gone !== true && event.allDay !== true;
  }, [layer, data, lookup, eventById, isViewer]);

  /** Moves a proposed new meeting, or proposes (or re-proposes) a move; back to where Outlook has it withdraws the proposal. */
  const moveTo = (entryId: string, start: string, end: string): boolean => {
    const pid = proposalIdOf(entryId);
    if (pid !== undefined) {
      const p = proposalById(pid);
      if (!p) return false;
      return renew.run({
        id: pid, principal: p.principal ?? "", subject: p.subject ?? "", start, end, allDay: p.allDay, location: p.location, online: p.online,
        requiredAttendees: p.requiredAttendees, optionalAttendees: p.optionalAttendees, categories: p.categories,
        showAs: (p.showAs || undefined) as NewMeeting["showAs"], importance: (p.importance || undefined) as NewMeeting["importance"],
        sensitivity: (p.sensitivity || undefined) as NewMeeting["sensitivity"], notes: p.notes,
      });
    }
    const id = eventIdOf(entryId);
    const event = eventById.get(id);
    const proposed = moveOf(id) !== undefined;
    const children = childrenOf(id);
    if (event && sameInstant(event.start, start) && sameInstant(event.end, end)) {
      // Back where Outlook has it: the proposal goes, and so do those its group move made.
      for (const p of proposals) if (!p._deleted && p.group === id && p.event !== id) withdraw.run({ event: p.event ?? "" });
      return proposed ? withdraw.run({ event: id }) : true;
    }
    // A parent moves with the engagements linked under it (5.2, B18).
    return children.length > 0 ? moveGroup.run({ event: id, start, end }) : move.run({ event: id, start, end });
  };

  /** The live engagements linked under an engagement. */
  const childrenOf = (id: string): string[] =>
    overlays.filter((o) => !o._deleted && o.parent === id && eventById.get(o.event ?? "")?.gone !== true && eventById.has(o.event ?? "")).map((o) => o.event ?? "");
  const proposedAt = (event: string) => {
    const p = moveOf(event);
    return p?.start && p.end ? { start: p.start, end: p.end } : undefined;
  };

  const onMove = (entryId: string, start: string, end: string) => {
    const pid = proposalIdOf(entryId);
    const earlier = pid !== undefined ? proposalById(pid) : moveOf(eventIdOf(entryId));
    const before = earlier?.start && earlier.end ? { start: earlier.start, end: earlier.end } : undefined;
    const title = data.faces.get(entryId)?.title ?? "The meeting";
    const children = pid === undefined ? childrenOf(eventIdOf(entryId)).map((event) => ({ event, before: proposedAt(event) })) : [];
    if (moveTo(entryId, start, end)) setLastMove({ entry: pid !== undefined ? entryId : eventIdOf(entryId), title, start, before, children });
  };

  /** An engagement as its block draws it: at the proposed time on the Proposed layer. */
  const drawnAt = (id: string, drawn: DiaryEvent) => {
    const e = eventById.get(id);
    return e && { ...e, start: drawn.start, end: drawn.end };
  };

  /** What a move of an entry to these instants would clash with, read against the diary as proposed (8.1). */
  // The diary as proposed, built once per data change: FullCalendar asks clashAt on every drag step.
  const proposedDiary = useMemo(() => {
    const live = events.filter((e) => !e._deleted && e.principal === principalId);
    const proposed = proposedRows(proposals.filter((p) => p.principal === principalId), live);
    const at = new Map(proposed.map((p) => [p.id, p]));
    const diary = [...live.map((e) => at.get(e.id) ?? e), ...proposed.filter((p) => !eventById.has(p.id))];
    const byId = new Map<string, (typeof diary)[number]>();
    for (const e of diary) if (!byId.has(e.id)) byId.set(e.id, e);
    return { diary, byId };
  }, [events, proposals, principalId, eventById]);
  const clashAt = useCallback((entryId: string, start: string, end: string): string | undefined => {
    const pid = proposalIdOf(entryId);
    const id = pid !== undefined ? newId(pid) : eventIdOf(entryId);
    const { diary, byId } = proposedDiary;
    const self = byId.get(id);
    if (!self) return undefined;
    const others = diary.filter((e) => e.id !== id);
    const found = clashesByEvent(clashes([{ ...self, start, end }, ...others], overlays, timezone)).get(id);
    if (!found) return undefined;
    const names = found.with.map((w) => { const e = byId.get(w); return e ? titleOf(e) : "another engagement"; });
    return `${CLASH_LABELS[found.severity]} with ${names.join(", ")}`;
  }, [proposedDiary, overlays, timezone]);

  /** A viewer's drag suggests the move (D15); nothing else changes. */
  const onSuggestMove = (entryId: string, start: string, end: string) => {
    const title = data.faces.get(entryId)?.title ?? "The meeting";
    if (suggest.run({ event: eventIdOf(entryId), kind: "move", start, end })) setLastSuggestion({ title, start });
  };

  /** Ctrl+Z straight after a move: back to the proposal it replaced, or no proposal at all. */
  const undo = () => {
    if (!lastMove) return;
    setLastMove(null);
    const pid = proposalIdOf(lastMove.entry);
    if (lastMove.before) {
      if (pid !== undefined) moveTo(lastMove.entry, lastMove.before.start, lastMove.before.end);
      else move.run({ event: lastMove.entry, ...lastMove.before });
    } else if (pid === undefined) withdraw.run({ event: lastMove.entry });
    for (const child of lastMove.children ?? []) {
      if (child.before) move.run({ event: child.event, ...child.before });
      else if (proposedAt(child.event)) withdraw.run({ event: child.event });
    }
  };

  useEffect(() => {
    if (!lastMove) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "z" && !typing(e.target)) {
        e.preventDefault();
        undo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // The filter: what it knows of each meeting shown, and which options are on.
  const options = useMemo(() => filterOptions(tags.filter((t) => !t._deleted)), [tags]);
  const factsOf = (shownId: string): FilterFacts => {
    const face = data.faces.get(shownId);
    const id = eventIdOf(shownId);
    const event = eventById.get(id);
    const overlay = overlayOf(id);
    return {
      clash: face?.clash?.severity,
      hold: face?.hold === true,
      routine: face ? isRoutine(face) : false,
      proposal: proposalIdOf(shownId) !== undefined || face?.proposed === true || face?.ghost === true,
      quiet: overlay?.quiet === true,
      priority: overlay?.priority ?? 4,
      tags: face?.tags.map((t) => t.id) ?? [],
      place: event?.masked === true ? "none" : placeOf(event?.location),
      prepNeeded: overlay?.prep === "needed",
      cardsIncomplete: shapesOf(id).some((c) => !c.complete),
    };
  };

  const propose = () => {
    setLayer("proposed");
    setDialog({ kind: "propose", day: date });
  };

  return (
    <>
      <DiaryCalendar
        events={filter.size ? shownEvents.filter((e) => matches(factsOf(e.id), filter, options)) : shownEvents}
        view={view}
        date={date}
        timeZone={timezone}
        dayStart={office?.dayStart || DEFAULT_DAY_START}
        dayEnd={office?.dayEnd || DEFAULT_DAY_END}
        onEventClick={onEventClick}
        onNavigate={setDate}
        onViewChange={setView}
        renderEvent={renderEvent}
        onMove={isViewer ? onSuggestMove : onMove}
        canMove={canMove}
        clashAt={clashAt}
        splitDays={split}
        onFocusEntry={setCardFor}
        renderDayHeader={layer === "graveyard" ? undefined : renderDayHeader}
        toolbarLine={chrome.line}
        toolbarExtra={
          <>
            {!isViewer && <Button size="sm" onClick={propose}><PlusIcon />Propose</Button>}
            <FilterMenu options={options} chosen={filter} onChange={setFilter} />
            {layer === "proposed" && <LiveAlpha value={liveAlpha} onChange={setLiveAlpha} />}
            <LensMenu value={lensId} onChange={setLensId} />
            <LayerSwitch value={layer} onChange={setLayer} />
            {chrome.switcher}
          </>
        }
      />
      <Dialog open={dialog !== null} onOpenChange={(next) => !next && setDialog(null)}>
        {dialog?.kind === "move" && <MoveDialog target={dialog.target} timeZone={timezone} suggest={dialog.suggest} onDone={() => setDialog(null)} />}
        {dialog?.kind === "propose" && (
          <ProposeDialog principal={principalId} timeZone={timezone} day={dialog.day} editing={dialog.editing} onDone={() => setDialog(null)} />
        )}
      </Dialog>
      {lastMove && (
        <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground" data-last-move="">
          {lastMove.title} proposed for {formatDay(lastMove.start, timezone)}, {formatTime(lastMove.start, timezone)}. Outlook is unchanged.
          <Button variant="link" size="sm" className="h-auto p-0 text-xs" onClick={undo}>Undo (Ctrl+Z)</Button>
        </p>
      )}
      {lastSuggestion && (
        <p role="status" className="text-xs text-muted-foreground" data-last-suggestion="">
          You suggested moving {lastSuggestion.title} to {formatDay(lastSuggestion.start, timezone)}, {formatTime(lastSuggestion.start, timezone)}. An assistant can take it or dismiss it.
        </p>
      )}
      {[withdraw.error, drop.error, archive.error, move.error, moveGroup.error, renew.error, suggest.error, take.error, dismiss.error].filter(Boolean).map((e) => <p key={e} role="alert" className="text-xs text-destructive">{e}</p>)}
    </>
  );
}
