// What the Timeline and Triage views share: a week of the principal's live diary,
// and the Today / previous / next bar that moves it.
import { useMemo, type ReactNode } from "react";
import { useRecords } from "@trellis/framework";
import { Button } from "@/components/ui/button";
import { PrevNext, ToolbarTitle } from "@/components/event-calendar-toolbar";
import { useApp } from "@/app/app-state";
import { useOffice } from "@/app/frame-data";
import { addDays, formatDay } from "@/domain/dates";
import { lensById } from "@/domain/lenses";
import { DEFAULT_DAY_END, DEFAULT_DAY_START, diaryData, type DiaryData } from "./calendar-data";
import { useChrome } from "./chrome";
import { weekDays, type WeekEntry } from "./week-model";
import type { DiaryEvent } from "@/calendar/diary-model";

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

/** The calendar views' shared day (app state), as a date and a setter: choosing today goes back to following today. */
export function useDiaryDate(): [string, (date: string) => void] {
  const { today, diaryDate, setDiaryDate } = useApp();
  return [diaryDate ?? today, (date: string) => setDiaryDate(date === today ? null : date)];
}

/** A week of the principal's live diary at the shared day, with the shared lens laid over it, and anchors holding what is inside them in the Overview. */
export function useWeek(principalId: string, overview = false): Week {
  const { timezone, now, lensId } = useApp();
  const office = useOffice();
  const events = useRecords("events");
  const overlays = useRecords("overlays");
  const tags = useRecords("tags");
  const [date, setDate] = useDiaryDate();
  const days = useMemo(() => weekDays(date), [date]);
  // Only a lens reads the clock, so without one the minute tick leaves the week alone.
  const lensNow = lensId ? now : null;
  const data = useMemo(() => {
    const lens = lensById(lensId);
    return diaryData(events, overlays, principalId, tags, lens && lensNow !== null ? { lens, now: new Date(lensNow) } : undefined, { layer: "live", proposals: [] }, timezone, overview);
  }, [events, overlays, principalId, tags, lensId, lensNow, timezone, overview]);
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
      <PrevNext prev={{ "aria-label": "Previous week", onClick: () => week.setDate(addDays(week.date, -7)) }} next={{ "aria-label": "Next week", onClick: () => week.setDate(addDays(week.date, 7)) }} />
      <ToolbarTitle title={label} line={line} live />
      <div className="ml-auto flex items-center gap-2">{children}{switcher}</div>
    </div>
  );
}
