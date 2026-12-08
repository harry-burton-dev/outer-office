// The diary for the chosen principal: day and week, read-only; the week as a
// timeline or a triage stream for clearing clashes; or the same meetings as a list
// to search, filter and sort. Clicking an event opens the
// engagement panel. Each view's toolbar names the principal and the latest
// import under its dates, and ends with the view switcher; with no events at all
// the screen points to the Import screen.
import { useState } from "react";
import { useRecord, useRecords } from "@trellis/framework";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useApp } from "@/app/app-state";
import { SELECTED } from "@/app/principal-switch";
import { usePeople } from "@/app/people";
import { EmptyState } from "@/app/ui";
import { formatDay, formatTime } from "@/domain/dates";
import { hasAnyEvent, latestImport } from "./calendar/calendar-data";
import { ChromeContext } from "./calendar/chrome";
import { Diary } from "./calendar/diary";
import { EventList } from "./calendar/event-list";
import { Timeline } from "./calendar/timeline";
import { Triage } from "./calendar/triage";

type View = "diary" | "timeline" | "triage" | "list";
const VIEWS: readonly View[] = ["diary", "timeline", "triage", "list"];

const TITLE = "Calendar";

function useHeaderLine(principalId: string, timezone: string): string {
  const principal = useRecord("principals", principalId);
  const imports = useRecords("imports");
  const last = latestImport(imports, principalId);
  const { nameOf } = usePeople();
  const who = principal && !principal._deleted ? [principal.code, principal.title].filter(Boolean) : [];
  const imported = last?.at ? [`Imported ${formatDay(last.at, timezone)} ${formatTime(last.at, timezone)} by ${last.by ? nameOf(last.by) : "someone"}`] : [];
  return [...who, ...imported].join(" · ");
}

function NoCalendar() {
  const { isViewer, go } = useApp();
  const action = isViewer ? undefined : <Button onClick={() => go("import")}>Import a calendar</Button>;
  return <EmptyState title="No calendar imported yet" action={action} />;
}

export function CalendarScreen() {
  const { principalId, timezone } = useApp();
  const events = useRecords("events");
  const line = useHeaderLine(principalId ?? "", timezone);
  const [view, setView] = useState<View>("diary");
  const [overview, setOverview] = useState(false);
  if (principalId === null) return <h1 className="sr-only">{TITLE}</h1>;
  const any = hasAnyEvent(events, principalId);
  const switcher = any ? (
    <div className="flex items-center gap-2">
    {(view === "diary" || view === "timeline") && (
      <Button variant="outline" size="sm" aria-pressed={overview} className={SELECTED} onClick={() => setOverview(!overview)}
        title="Anchors hold the meetings inside them; three or more in a half hour collapse into +N Clashes">Overview</Button>
    )}
    <ToggleGroup aria-label="View" variant="outline" size="sm" spacing={0} value={[view]} onValueChange={(next: unknown[]) => VIEWS.includes(next[0] as View) && setView(next[0] as View)}>
      <ToggleGroupItem value="diary" className={SELECTED}>Diary</ToggleGroupItem>
      <ToggleGroupItem value="timeline" className={SELECTED}>Timeline</ToggleGroupItem>
      <ToggleGroupItem value="triage" className={SELECTED}>Triage</ToggleGroupItem>
      <ToggleGroupItem value="list" className={SELECTED}>List</ToggleGroupItem>
    </ToggleGroup>
    </div>
  ) : undefined;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <h1 className="sr-only">{TITLE}</h1>
      <ChromeContext value={{ line: line || undefined, switcher }}>
      {!any ? <>{line && <p className="pb-4 text-sm text-muted-foreground">{line}</p>}<NoCalendar /></>
        : view === "list" ? <EventList key={principalId} principalId={principalId} />
        : view === "timeline" ? <Timeline key={principalId} principalId={principalId} overview={overview} />
        : view === "triage" ? <Triage key={principalId} principalId={principalId} />
        : <Diary principalId={principalId} overview={overview} />}
      </ChromeContext>
    </div>
  );
}
