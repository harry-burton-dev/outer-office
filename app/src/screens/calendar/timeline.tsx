// The Timeline ("flight board"): the week as rows, Monday to Sunday, with the
// hours running across. A day grows a row for each meeting at the same time, so
// every title shows in full width. For reading the shape of each day: its rhythm,
// the gaps between meetings, and where it runs past the office day.
import { useEffect, useRef, useState } from "react";
import { useApp } from "@/app/app-state";
import { dateIn, formatDay, formatTime } from "@/domain/dates";
import { collisions } from "@/calendar/lanes";
import { fillOf } from "./event-face";
import { hourSpan, packRows, positionOf, timedOn } from "./week-model";
import { useWeek, WeekNav, type WeekItem } from "./week-views";

const ROW_PX = 28;
/** A label's width in pixels, roughly: an average character at text-xs, plus padding. */
const labelPx = (title: string) => title.length * 6.5 + 14;

/** `overview`: anchors hold the meetings inside them as pills, and three or more in a half hour collapse into "+N Clashes". */
export function Timeline({ principalId, overview = false }: { principalId: string; overview?: boolean }) {
  const { timezone, today, openPanel, scheme } = useApp();
  const week = useWeek(principalId, null, overview);
  /** Collapsed clashes opened inline, by the id of the meeting they collapsed under. */
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const hold = (id: string) => week.data.faces.get(id)?.hold === true;
  const collapsed = overview ? collisions(week.entries.map((e) => ({ ...e, hold: hold(e.id) }))) : undefined;
  const hidden = (id: string) => collapsed?.under.has(id) === true && !opened.has(collapsed.under.get(id) ?? "");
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
    const under = collapsed?.more.get(e.id) ?? [];
    const fill = face?.macro ? { className: "border border-dashed border-foreground/25 bg-foreground/[0.04]" } : face ? fillOf(face, scheme) : { className: "" };
    return (
      <div key={e.id} className="contents">
      <button key={e.id} type="button" title={`${title}, ${time}`} aria-label={`${title}, ${formatDay(e.start, timezone)}, ${time}`}
        onClick={() => openPanel({ kind: "engagement", id: e.id })}
        className={`absolute inset-y-0.5 flex text-left text-xs outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ${face?.children?.length ? "items-start pt-1" : "items-center"}`}
        style={{ left: `${left}%`, width: `${width}%` }}>
        <span aria-hidden className={`absolute inset-0 ${fill.className}`} style={fill.style} />
        {/* The full title, running past a short bar: packRows keeps the next bar clear of it. */}
        <span className="relative whitespace-nowrap px-1.5 font-medium">{title}</span>
      </button>
      {/* In the Overview, the meetings inside an anchor sit on its second line as pills at their own times. */}
      {face?.children?.map((c) => {
        const from = positionOf(c.start, timezone, span, day) * 100;
        return (
          <button key={c.id} type="button" title={`${c.title}, ${formatTime(c.start, timezone)} to ${formatTime(c.end, timezone)}`}
            onClick={() => openPanel({ kind: "engagement", id: c.id })}
            className="absolute z-10 flex items-center whitespace-nowrap border border-[rgba(56,139,253,0.45)] bg-background px-1.5 text-xs outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            style={{ left: `${from}%`, top: ROW_PX - 2, height: ROW_PX - 6 }}>
            {c.title}
          </button>
        );
      })}
      {under.length > 0 && (
        <button type="button" aria-expanded={opened.has(e.id)} data-clash-drawer=""
          onClick={() => setOpened((s) => { const next = new Set(s); if (!next.delete(e.id)) next.add(e.id); return next; })}
          className="absolute top-1 z-10 h-5 whitespace-nowrap bg-destructive px-1 text-xs font-medium text-white outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          style={{ left: `calc(${left}% + ${labelPx(title)}px)` }}>
          {opened.has(e.id) ? "Hide clashes" : `+${under.length} Clash${under.length === 1 ? "" : "es"}`}
        </button>
      )}
      </div>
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
            const items = timedOn(week.entries, day, timezone).filter((e) => !hidden(e.id));
            const allDay = week.entries.filter((e) => e.allDay && dateIn(e.start, timezone) <= day && (day < dateIn(e.end, timezone) || dateIn(e.start, timezone) === day));
            const msPerPx = ((span.to - span.from) * 3_600_000) / trackPx;
            // A label reaches past its bar; so does a "+N Clashes" badge after it, and an anchor's last pill.
            const reach = (e: WeekItem) => {
              const face = week.data.faces.get(e.id);
              const badge = (collapsed?.more.get(e.id)?.length ?? 0) > 0 ? 90 : 0;
              const pills = (face?.children ?? []).map((c) => Date.parse(c.start) + labelPx(c.title) * msPerPx);
              return Math.max(Date.parse(e.start) + (labelPx(face?.title ?? e.title) + badge) * msPerPx, ...pills);
            };
            const rows = packRows(items, reach);
            // A row holding an anchor with pills is two lines tall: its title, then the pills.
            const rowPx = rows.map((row) => (row.some((e) => (week.data.faces.get(e.id)?.children?.length ?? 0) > 0) ? 2 * ROW_PX : ROW_PX));
            const tops = rowPx.map((_, i) => 4 + rowPx.slice(0, i).reduce((a, b) => a + b, 0));
            const height = Math.max(rowPx.reduce((a, b) => a + b, 0), ROW_PX) + 8;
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
                  {hours.map((h) => <div key={h} aria-hidden className="absolute inset-y-0 border-l border-black/[0.04] dark:border-white/[0.03]" style={{ left: `${((h - span.from) / (span.to - span.from)) * 100}%` }} />)}
                  {rows.map((row, i) => (
                    <div key={i} className="absolute inset-x-0" style={{ top: tops[i], height: rowPx[i] }}>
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
