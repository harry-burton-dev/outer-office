// Triage: the week as one stream, a day at a time, for clearing clashes. Each day
// opens with its numbers (free time, first start to last end, clashes); each
// meeting is one row; meetings clashes() pairs sit in one bracket, coloured by
// its worst clash. The inspector beside it shows the chosen clash: how long each pair
// overlaps, who is in each meeting, and three fixes. None of them touches Outlook:
// Keep A sets B quiet, Move B proposes a new time, and Convert B to hold has the
// office treat B as a hold.
import { useMemo, useState } from "react";
import { useRecords } from "@trellis/framework";
import { PlusIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useApp } from "@/app/app-state";
import { commands } from "@/domain/commands";
import { CLASH_SEVERITIES, clashes, type ClashSeverity } from "@/domain/clashes";
import { formatDay, formatTime } from "@/domain/dates";
import { daySummary } from "@/domain/day-summary";
import { namesOf } from "@/domain/sheets";
import { useRun } from "../tasks/use-run";
import { CLASH_LABELS, CLASH_TONES, fillOf } from "./event-face";
import { LensMenu } from "./lens-menu";
import { MoveDialog, type MoveTarget } from "./move-dialog";
import { ProposeDialog } from "./propose-dialog";
import { duration, stream, telemetry, timedOn, type Conflict } from "./week-model";
import { useWeek, WeekNav, type WeekItem } from "./week-views";

type Dialogs = { kind: "move"; target: MoveTarget } | { kind: "propose"; day: string } | null;

const keyOf = (c: Conflict) => c.ids.join(",");
const plural = (one: string, many: string) => (n: number) => (n === 1 ? one : many);
/** A day header's counts, worded as the day summary words them. */
const DAY_COUNT: Record<ClashSeverity, (n: number) => string> = {
  hard: plural("clash", "clashes"), soft: plural("soft clash", "soft clashes"), away: plural("clash with time away", "clashes with time away"),
};

export function Triage({ principalId }: { principalId: string }) {
  const { timezone, today, isViewer, openPanel, scheme, lensId, setLensId } = useApp();
  const week = useWeek(principalId);
  const events = useRecords("events");
  const overlays = useRecords("overlays");
  const set = useRun(commands.overlaySet);
  const [chosen, setChosen] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialogs>(null);
  const [done, setDone] = useState("");

  const liveClashes = useMemo(() => clashes(events.filter((e) => e.principal === principalId), overlays, timezone), [events, overlays, principalId, timezone]);
  // Choosing a conflict or a fix re-renders; the week's streams only change with the data.
  const { days, conflicts } = useMemo(() => {
    const days = week.days.map((day) => {
      const items = timedOn(week.entries, day, timezone);
      const counts = daySummary({ date: day, zone: timezone, principal: principalId, events, overlays, clashes: liveClashes, dayStart: week.dayStart, dayEnd: week.dayEnd }).clashes;
      return { day, items: stream(items, liveClashes), numbers: telemetry(items, timezone, week.dayStart, week.dayEnd), counts };
    });
    const conflicts = days.flatMap((d) => d.items.flatMap((i) => (i.kind === "conflict" ? [{ day: d.day, conflict: i.conflict }] : [])));
    return { days, conflicts };
  }, [week.days, week.entries, week.dayStart, week.dayEnd, events, overlays, liveClashes, principalId, timezone]);
  const shown = conflicts.find((c) => keyOf(c.conflict) === chosen) ?? conflicts[0];

  const byId = new Map(week.entries.map((e) => [e.id, e]));
  const titleOf = (id: string) => week.data.faces.get(id)?.title ?? byId.get(id)?.title ?? "Meeting";
  const clock = (from: string, to: string) => `${formatTime(from, timezone)}–${formatTime(to, timezone)}`;

  const run = (input: { event: string; quiet?: boolean; held?: boolean }, words: string) => {
    if (set.run(input)) setDone(`${words} Outlook is unchanged.`);
  };

  const row = (e: WeekItem) => {
    const face = week.data.faces.get(e.id);
    const event = events.find((x) => x.id === e.id);
    const place = event?.masked === true ? "" : event?.location?.trim() ?? "";
    return (
      <button key={e.id} type="button" onClick={() => openPanel({ kind: "engagement", id: e.id })}
        className="grid w-full grid-cols-[7.5rem_1fr_auto] items-center gap-3 border-b px-3 py-2 text-left text-sm outline-none last:border-b-0 hover:bg-foreground/5 focus-visible:ring-3 focus-visible:ring-ring/50">
        <span className="flex items-center gap-2 tabular-nums text-muted-foreground">
          <span aria-hidden className={`size-2.5 shrink-0 ${face ? fillOf(face, scheme).className : ""}`} style={face ? fillOf(face, scheme).style : undefined} />
          {clock(e.start, e.end)}
        </span>
        <span className="min-w-0 truncate font-medium">{face?.lensText ?? face?.title ?? e.title}</span>
        <span className="flex min-w-0 items-center justify-end gap-1.5 text-xs text-muted-foreground">
          {place && <span className="max-w-48 truncate">{place}</span>}
          {face?.tags.map((t) => <Badge key={t.id} variant="outline">{t.name}</Badge>)}
        </span>
      </button>
    );
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3" data-triage="">
      <WeekNav week={week}>
        {!isViewer && <Button size="sm" onClick={() => setDialog({ kind: "propose", day: week.days.includes(today) ? today : week.days[0] ?? today })}><PlusIcon />Propose</Button>}
        <LensMenu value={lensId} onChange={setLensId} />
      </WeekNav>
      <div className="grid min-h-0 flex-1 grid-cols-[3fr_2fr] gap-4">
        <div className="min-h-0 overflow-auto" aria-label="Meetings by day">
          {days.map(({ day, items, numbers, counts }) => (
            <section key={day} aria-label={formatDay(`${day}T12:00:00Z`, timezone)} data-day={day}>
              <h3 className="sticky top-0 z-10 border-b bg-background px-3 py-2 text-sm font-medium">
                {formatDay(`${day}T12:00:00Z`, timezone)}
                <span className="font-normal text-muted-foreground tabular-nums">
                  {` · ${duration(numbers.free)} free`}{numbers.first && ` · ${numbers.first}–${numbers.last}`}
                  {CLASH_SEVERITIES.filter((s) => counts[s] > 0).map((s) => (
                    <span key={s} className={CLASH_TONES[s].text}>{` · ${counts[s]} ${DAY_COUNT[s](counts[s])}`}</span>
                  ))}
                </span>
              </h3>
              {items.length === 0 && <p className="px-3 py-2 text-sm text-muted-foreground">Nothing timed.</p>}
              {items.map((item) =>
                item.kind === "one" ? row(item.entry) : (
                  <div key={keyOf(item.conflict)} role="group" aria-label={`${CLASH_LABELS[item.conflict.severity]} ${clock(item.conflict.from, item.conflict.to)}`}
                    className={`my-1 border ${CLASH_TONES[item.conflict.severity].bracket} ${shown && keyOf(shown.conflict) === keyOf(item.conflict) ? "ring-2 ring-ring/50" : ""}`}>
                    <button type="button" onClick={() => setChosen(keyOf(item.conflict))} aria-pressed={shown !== undefined && keyOf(shown.conflict) === keyOf(item.conflict)}
                      className={`w-full px-3 py-1 text-left text-xs font-medium tabular-nums outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 ${CLASH_TONES[item.conflict.severity].text}`}>
                      {CLASH_LABELS[item.conflict.severity]}: {clock(item.conflict.from, item.conflict.to)}
                    </button>
                    {item.entries.map(row)}
                  </div>
                ),
              )}
            </section>
          ))}
        </div>
        <aside className="min-h-0 overflow-auto border-l pl-4" aria-label="Clash inspector">
          {!shown ? (
            <p className="text-sm text-muted-foreground">No clashes this week.</p>
          ) : (
            <div className="flex flex-col gap-4">
              <div>
                <h3 className="text-sm font-medium">{CLASH_LABELS[shown.conflict.severity]}, {formatDay(shown.conflict.from, timezone)} {clock(shown.conflict.from, shown.conflict.to)}</h3>
                <p className="text-xs text-muted-foreground">{conflicts.length} clash{conflicts.length === 1 ? "" : "es"} this week. Choose a bracket to inspect it.</p>
              </div>
              <ul className="flex flex-col gap-2">
                {shown.conflict.ids.map((id) => {
                  const e = byId.get(id);
                  const event = events.find((x) => x.id === id);
                  const people = event?.masked === true ? [] : namesOf(event?.requiredAttendees);
                  return (
                    <li key={id} className="text-sm">
                      <span className="font-medium">{titleOf(id)}</span>
                      {e && <span className="text-muted-foreground tabular-nums">{` ${clock(e.start, e.end)}`}</span>}
                      <p className="text-xs text-muted-foreground">{people.length > 0 ? `With ${people.join(", ")}` : "No attendees listed."}</p>
                    </li>
                  );
                })}
              </ul>
              {shown.conflict.pairs.map((p) => {
                const b = byId.get(p.b);
                return (
                  <div key={`${p.a}-${p.b}`} className="flex flex-col gap-2 border p-3" data-pair="">
                    <p className="text-sm">
                      <span className="text-muted-foreground">A </span>{titleOf(p.a)}<br />
                      <span className="text-muted-foreground">B </span>{titleOf(p.b)}
                    </p>
                    <p className="text-xs tabular-nums">
                      <span className={CLASH_TONES[p.severity].text}>{CLASH_LABELS[p.severity]}</span> · Overlap {clock(p.from, p.to)} = {p.minutes} min
                    </p>
                    {!isViewer && b && (
                      <div className="flex flex-wrap gap-2">
                        <Button variant="outline" size="sm" onClick={() => run({ event: p.b, quiet: true }, `${titleOf(p.b)} set quiet, so it no longer counts as a clash.`)}>Keep A</Button>
                        <Button variant="outline" size="sm" onClick={() => setDialog({ kind: "move", target: { id: p.b, title: titleOf(p.b), start: b.start, end: b.end } })}>Move B</Button>
                        <Button variant="outline" size="sm" onClick={() => run({ event: p.b, held: true }, `The office now treats ${titleOf(p.b)} as a hold.`)}>Convert B to hold</Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {done && <p role="status" className="mt-3 text-xs text-muted-foreground">{done}</p>}
          {set.error && <p role="alert" className="mt-3 text-xs text-destructive">{set.error}</p>}
        </aside>
      </div>
      <Dialog open={dialog !== null} onOpenChange={(next) => !next && setDialog(null)}>
        {dialog?.kind === "move" && <MoveDialog target={dialog.target} timeZone={timezone} onDone={() => setDialog(null)} />}
        {dialog?.kind === "propose" && <ProposeDialog principal={principalId} timeZone={timezone} day={dialog.day} onDone={() => setDialog(null)} />}
      </Dialog>
    </div>
  );
}
