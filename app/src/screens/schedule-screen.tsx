// Schedule Update: what has been happening to the chosen principal's diary, one
// Outlook sync at a time, newest first, with the office's side of each change.
// Opens on what is new since the user last looked; earlier syncs are a click away.
// The Log stays the raw record of every row.
import { useEffect, useMemo, useState } from "react";
import { useRecords } from "@trellis/framework";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/app/ui";
import { useApp } from "@/app/app-state";
import { commands } from "@/domain/commands";
import { scheduleScope } from "@/domain/commands/schedule";
import { formatDay, formatTime } from "@/domain/dates";
import { FIRST_LOOK_DAYS } from "@/domain/home";
import { useRun } from "./tasks/use-run";
import { scheduleEntries, type ScheduleChange, type ScheduleEntry } from "./schedule/schedule-model";

/** Changes shown for one sync before "Show all". */
const FIRST_CHANGES = 10;
const DAY_MS = 86_400_000;

function Change({ change }: { change: ScheduleChange }) {
  const { openPanel } = useApp();
  const body = (
    <>
      <span>{change.text}</span>
      {change.context.length > 0 && <span className="text-xs text-muted-foreground">{change.context.join(" · ")}</span>}
    </>
  );
  return (
    <li data-change={change.kind}>
      {change.event ? (
        <button type="button" className="flex w-full flex-col items-start gap-0.5 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted focus-visible:outline-2" onClick={() => openPanel({ kind: "engagement", id: change.event })}>
          {body}
        </button>
      ) : (
        <div className="flex flex-col gap-0.5 px-2 py-1.5 text-sm">{body}</div>
      )}
    </li>
  );
}

function Entry({ entry }: { entry: ScheduleEntry }) {
  const { timezone } = useApp();
  const [all, setAll] = useState(false);
  const shown = all ? entry.changes : entry.changes.slice(0, FIRST_CHANGES);
  return (
    <section aria-label={`${entry.source}, ${formatDay(entry.at, timezone)} ${formatTime(entry.at, timezone)}`} className="flex flex-col gap-2 rounded-lg border p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-medium">{formatDay(entry.at, timezone)}, {formatTime(entry.at, timezone)} · {entry.source}</h2>
        <span className="text-sm text-muted-foreground">{entry.summary}</span>
      </div>
      {shown.length > 0 && <ul className="flex flex-col">{shown.map((c, i) => <Change key={`${c.event}-${i}`} change={c} />)}</ul>}
      {entry.changes.length > shown.length && (
        <div><Button variant="outline" size="sm" onClick={() => setAll(true)}>Show all {entry.changes.length}</Button></div>
      )}
    </section>
  );
}

export function ScheduleScreen({ principalId }: { principalId: string }) {
  const { userId, timezone, now } = useApp();
  const [imports, log, events, overlays, cards, tasks, history, seen] = [
    useRecords("imports"), useRecords("log"), useRecords("events"), useRecords("overlays"),
    useRecords("cards"), useRecords("tasks"), useRecords("eventHistory"), useRecords("seen"),
  ];
  const entries = useMemo(
    () => scheduleEntries({ principal: principalId, imports, log, events, overlays, cards, tasks, history, zone: timezone }),
    [principalId, imports, log, events, overlays, cards, tasks, history, timezone],
  );
  // When the user last looked, as it was when the screen opened, so what is new stays marked while they read.
  const [since] = useState(() => {
    const mine = seen.find((s) => !s._deleted && s.userId === userId && s.scope === scheduleScope(principalId));
    return mine?.at || new Date(Date.parse(now) - FIRST_LOOK_DAYS * DAY_MS).toISOString();
  });
  const [earlier, setEarlier] = useState(false);
  const markSeen = useRun(commands.scheduleMarkSeen);
  const newest = entries[0]?.at;
  useEffect(() => {
    if (newest && newest > since) markSeen.run({ principal: principalId, upTo: newest });
    // Marked once per newest sync: markSeen is a new object each render.
  }, [newest, principalId]);

  const fresh = entries.filter((e) => e.at > since);
  const older = entries.filter((e) => e.at <= since);
  const sinceText = `${formatDay(since, timezone)}, ${formatTime(since, timezone)}`;
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Schedule Update" description="What Outlook has changed in this diary, sync by sync, with the office's side of each change. Select a change to open the meeting." />
      {entries.length === 0 ? (
        <EmptyState title="No syncs or imports yet" body="Changes appear here after the diary is synced or imported." />
      ) : (
        <>
          <h2 className="text-sm text-muted-foreground">{fresh.length > 0 ? `New since you last looked (${sinceText})` : `Nothing new since you last looked (${sinceText})`}</h2>
          {fresh.map((e) => <Entry key={e.id} entry={e} />)}
          {older.length > 0 && !earlier && (
            <div><Button variant="outline" onClick={() => setEarlier(true)}>Show earlier ({older.length})</Button></div>
          )}
          {earlier && older.map((e) => <Entry key={e.id} entry={e} />)}
        </>
      )}
    </div>
  );
}
