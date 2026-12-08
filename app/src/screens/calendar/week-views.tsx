// What the Timeline and Triage views share: a week of the principal's live diary,
// and the Today / previous / next bar that moves it.
import { useMemo, useState, type ReactNode } from "react";
import { useRecords } from "@trellis/framework";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useApp } from "@/app/app-state";
import { useOffice } from "@/app/frame-data";
import { addDays, formatDay } from "@/domain/dates";
import { lensById } from "@/domain/lenses";
import { DEFAULT_DAY_END, DEFAULT_DAY_START, diaryData, type DiaryData } from "./calendar-data";
import { useChrome } from "./chrome";
import { weekDays, type WeekEntry } from "./week-model";
import type { DiaryEvent } from "@/calendar/diary-calendar";

export type WeekItem = WeekEntry & DiaryEvent;

export interface Week {
  date: string;
  setDate(date: string): void;
  /** Monday to Sunday, YYYY-MM-DD. */
  days: string[];
  data: DiaryData;
  /** The week's entries on the live diary, with whether each is in a clash. */
  entries: WeekItem[];
  dayStart: string;
  dayEnd: string;
}

/** A week of the principal's live diary, with a lens laid over it when one is chosen, and anchors holding what is inside them in the Overview. */
export function useWeek(principalId: string, lensId: string | null = null, overview = false): Week {
  const { timezone, today, now } = useApp();
  const office = useOffice();
  const events = useRecords("events");
  const overlays = useRecords("overlays");
  const tags = useRecords("tags");
  const [date, setDate] = useState(today);
  const days = weekDays(date);
  const data = useMemo(() => {
    const lens = lensById(lensId);
    return diaryData(events, overlays, principalId, tags, lens ? { lens, now: new Date(now) } : undefined, { layer: "live", proposals: [] }, timezone, overview);
  }, [events, overlays, principalId, tags, lensId, now, timezone, overview]);
  const entries = useMemo(
    () => data.events.map((e) => ({ ...e, clash: data.faces.get(e.id)?.clash !== undefined })),
    [data],
  );
  return { date, setDate, days, data, entries, dayStart: office?.dayStart || DEFAULT_DAY_START, dayEnd: office?.dayEnd || DEFAULT_DAY_END };
}

/** Today, previous and next week, the week's dates, and any extra controls on the right. */
export function WeekNav({ week, children }: { week: Week; children?: ReactNode }) {
  const { timezone, today } = useApp();
  const { line, switcher } = useChrome();
  const [first, last] = [week.days[0] ?? week.date, week.days[6] ?? week.date];
  const label = `${formatDay(`${first}T12:00:00Z`, timezone)} to ${formatDay(`${last}T12:00:00Z`, timezone)}`;
  return (
    <div className="flex flex-wrap items-center gap-2 border-b pb-3">
      <Button variant="outline" size="sm" onClick={() => week.setDate(today)}>Today</Button>
      <span className="flex">
        <Button variant="outline" size="icon-sm" className="rounded-r-none" aria-label="Previous week" onClick={() => week.setDate(addDays(week.date, -7))}><ChevronLeftIcon /></Button>
        <Button variant="outline" size="icon-sm" className="rounded-l-none border-l-0" aria-label="Next week" onClick={() => week.setDate(addDays(week.date, 7))}><ChevronRightIcon /></Button>
      </span>
      <div className="flex min-w-0 flex-col">
        <h2 className="text-base font-semibold" aria-live="polite">{label}</h2>
        {line && <p className="truncate font-mono text-xs text-muted-foreground">{line}</p>}
      </div>
      <div className="ml-auto flex items-center gap-2">{children}{switcher}</div>
    </div>
  );
}
