// The Timeline ("flight board"): the week as rows, Monday to Sunday, with the
// hours running across. A day grows a row for each meeting at the same time, so
// every title shows in full width. For reading the shape of each day: its rhythm,
// the gaps between meetings, and where it runs past the office day.
import { useEffect, useRef, useState } from "react";
import { useApp } from "@/app/app-state";
import { dateIn, formatDay, formatTime } from "@/domain/dates";
import { TONE_FILL, toneOf } from "./event-face";
import { hourSpan, packRows, positionOf, timedOn } from "./week-model";
import { useWeek, WeekNav, type WeekItem } from "./week-views";

const ROW_PX = 28;
/** A label's width in pixels, roughly: an average character at text-xs, plus padding. */
const labelPx = (title: string) => title.length * 6.5 + 14;

export function Timeline({ principalId }: { principalId: string }) {
  const { timezone, today, openPanel } = useApp();
  const week = useWeek(principalId);
  // The track's width, so each label's length can be turned into time.
  const track = useRef<HTMLDivElement>(null);
  const [trackPx, setTrackPx] = useState(1000);
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const watch = new ResizeObserver(() => setTrackPx(el.clientWidth || 1000));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const inWeek = week.days.flatMap((day) => timedOn(week.entries, day, timezone));
  const span = hourSpan(inWeek, timezone);
  const hours = Array.from({ length: span.to - span.from }, (_, i) => span.from + i);
  const at = (clock: string) => ((Number(clock.slice(0, 2)) + Number(clock.slice(3, 5)) / 60 - span.from) / (span.to - span.from)) * 100;
  const [open, close] = [Math.max(at(week.dayStart), 0), Math.min(at(week.dayEnd), 100)];

  const bar = (e: WeekItem, day: string) => {
    const face = week.data.faces.get(e.id);
    const left = positionOf(e.start, timezone, span, day) * 100;
    const width = Math.max(positionOf(e.end, timezone, span, day) * 100 - left, 0.5);
    const title = face?.title ?? e.title;
    const time = `${formatTime(e.start, timezone)} to ${formatTime(e.end, timezone)}`;
    return (
      <button key={e.id} type="button" title={`${title}, ${time}`} aria-label={`${title}, ${formatDay(e.start, timezone)}, ${time}`}
        onClick={() => openPanel({ kind: "engagement", id: e.id })}
        className="absolute inset-y-0.5 flex items-center text-left text-xs outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        style={{ left: `${left}%`, width: `${width}%` }}>
        <span aria-hidden className={`absolute inset-0 ${face ? TONE_FILL[toneOf(face)] : ""}`} />
        {/* The full title, running past a short bar: packRows keeps the next bar clear of it. */}
        <span className="relative whitespace-nowrap px-1.5 font-medium">{title}</span>
      </button>
    );
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3" data-timeline="">
      <WeekNav week={week} />
      <div className="min-h-0 flex-1 overflow-auto">
        <div className="grid min-w-[60rem] grid-cols-[7rem_1fr]">
          <div />
          <div ref={track} className="relative h-6 border-b">
            {hours.map((h) => (
              <span key={h} className="absolute top-0 -translate-x-1/2 text-xs text-muted-foreground tabular-nums first:translate-x-0" style={{ left: `${((h - span.from) / (span.to - span.from)) * 100}%` }}>
                {String(h).padStart(2, "0")}:00
              </span>
            ))}
          </div>
          {week.days.map((day) => {
            const items = timedOn(week.entries, day, timezone);
            const allDay = week.entries.filter((e) => e.allDay && dateIn(e.start, timezone) <= day && (day < dateIn(e.end, timezone) || dateIn(e.start, timezone) === day));
            const msPerPx = ((span.to - span.from) * 3_600_000) / trackPx;
            const rows = packRows(items, (e) => Date.parse(e.start) + labelPx(week.data.faces.get(e.id)?.title ?? e.title) * msPerPx);
            const height = Math.max(rows.length, 1) * ROW_PX + 8;
            return (
              <div key={day} className="contents" data-day={day}>
                <div className={`flex flex-col justify-center border-b px-2 py-1 text-sm ${day === today ? "font-medium" : ""}`} style={{ minHeight: height }}>
                  <span>{formatDay(`${day}T12:00:00Z`, timezone)}</span>
                  {allDay.map((e) => <span key={e.id} className="truncate text-xs text-muted-foreground">{week.data.faces.get(e.id)?.title ?? e.title}</span>)}
                </div>
                <div className="relative border-b" style={{ height }}>
                  {/* Outside the office day is shaded, so where a day runs early or late shows at a glance. */}
                  <div aria-hidden className="absolute inset-y-0 left-0 bg-foreground/5" style={{ width: `${open}%` }} />
                  <div aria-hidden className="absolute inset-y-0 right-0 bg-foreground/5" style={{ width: `${100 - close}%` }} />
                  {hours.map((h) => <div key={h} aria-hidden className="absolute inset-y-0 border-l border-dashed border-foreground/10" style={{ left: `${((h - span.from) / (span.to - span.from)) * 100}%` }} />)}
                  {rows.map((row, i) => (
                    <div key={i} className="absolute inset-x-0" style={{ top: 4 + i * ROW_PX, height: ROW_PX }}>
                      {row.map((e) => bar(e, day))}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
