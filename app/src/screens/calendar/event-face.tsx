// What sits inside one diary event: the subject, then its tags and up to two small marks.
import type { CSSProperties } from "react";
import { ShapeIcon } from "@/cards/shape-icon";
import { TagDot } from "@/tags/tag-dot";
import { formatTime } from "@/domain/dates";
import type { ClashSeverity } from "@/domain/clashes";
import type { SchemeId } from "@/domain/schemes";
import { MASKED_TITLE } from "@/domain/selectors";
import type { EventFace } from "./calendar-data";

/** How each clash severity reads, for the edge's label and the hover text. */
export const CLASH_LABELS: Record<ClashSeverity, string> = { hard: "Clash", soft: "Soft clash", away: "Clashes with time away" };
/** Each severity's colour, as the day summary shows it: text, and a bracket's border and wash. */
export const CLASH_TONES: Record<ClashSeverity, { text: string; bracket: string }> = {
  hard: { text: "text-destructive", bracket: "border-destructive/60 bg-destructive/5" },
  soft: { text: "text-warning", bracket: "border-warning/60 bg-warning/5" },
  away: { text: "text-info", bracket: "border-info/60 bg-info/5" },
};
/** The clash edge's colour by severity: hard is the strongest. */

/**
 * "Rack focus" (OUT-85): routine blocks recede and what matters comes forward.
 * Routine (a hold, a private block, reading or prep time) sits flush with the grid,
 * dim and borderless. A firm commitment is a bright slate card with a blue top edge.
 * A hard clash glows coral and keeps its hatching, so conflicts draw the eye first.
 */
export type Tone = "clash" | "routine" | "firm";
const ROUTINE_TITLE = /^\s*(reading|prep|admin|focus|personal|travel time)\b/i;
/** A hold, a private block, or reading, prep or admin time. */
export const isRoutine = (face: EventFace): boolean => face.hold === true || face.title === MASKED_TITLE || ROUTINE_TITLE.test(face.title);
export const toneOf = (face: EventFace): Tone => face.clash?.severity === "hard" ? "clash" : isRoutine(face) ? "routine" : "firm";
const HATCH = "[background-image:repeating-linear-gradient(135deg,transparent_0_5px,var(--event-clash-hatch)_5px_7px)]";
/** The surface drawn over the meeting's block, from the event tokens in index.css. */
export const TONE_FILL: Record<Tone, string> = {
  clash: `border border-event-clash-edge bg-event-clash ${HATCH}`,
  routine: "border border-event-routine-border bg-event-routine",
  firm: "border border-event-firm-border border-t-2 border-t-event-firm-edge bg-event-firm",
};
/** The surface drawn over a meeting's block in a colour scheme: an Overview anchor dashed, otherwise Rack Focus by tone, Default by its first tag's colour. */
export function fillOf(face: EventFace, scheme: SchemeId): { className: string; style?: CSSProperties; tone?: Tone } {
  if (face.macro) return { className: "border border-dashed border-foreground/25 bg-foreground/[0.04]" };
  if (scheme === "rack") {
    const tone = toneOf(face);
    return { className: TONE_FILL[tone], tone };
  }
  const colour = face.tags[0]?.colour || "var(--muted-foreground)";
  return {
    className: `border ${face.clash?.severity === "hard" ? HATCH : ""}`,
    style: { backgroundColor: `color-mix(in srgb, ${colour} 16%, var(--background))`, borderColor: `color-mix(in srgb, ${colour} 40%, transparent)`, borderLeft: `3px solid ${colour}` },
  };
}
const TONE_TITLE: Record<Tone, string> = { clash: "text-event-clash-title", routine: "text-event-routine-text", firm: "text-event-firm-title" };
const TONE_TIME: Record<Tone, string> = { clash: "text-event-clash-time", routine: "text-event-routine-text", firm: "text-event-firm-time" };

/** A card on the meeting, as its template's shape: solid once complete, faint until then. */
export interface CardShape {
  id: string;
  shape: string | undefined;
  complete: boolean;
}

export interface EventFaceViewProps {
  face: EventFace;
  shapes?: readonly CardShape[];
  /** The meeting's times, shown small under the title. */
  time?: string;
  /** The office's zone, for the times of linked engagements drawn inside. */
  timeZone?: string;
  /** How many lines the title may wrap onto, by the meeting's height; 1 cuts it short with an ellipsis. */
  lines?: TitleLines;
  /** The colour scheme: under Rack Focus the title and time take the meeting's tone. */
  scheme?: SchemeId;
}

export type TitleLines = 1 | 2 | 3;
const CLAMP: Record<TitleLines, string> = { 1: "truncate", 2: "line-clamp-2 hyphens-auto", 3: "line-clamp-3 hyphens-auto" };

export function EventFaceView({ face, shapes = [], time, timeZone = "UTC", lines = 1, scheme = "default" }: EventFaceViewProps) {
  // A lens or a ghost speaks for itself; otherwise, under Rack Focus, the title and time take the meeting's tone.
  const tone = face.lensFill || face.ghost || scheme !== "rack" ? undefined : toneOf(face);
  return (
    <div className="flex min-w-0 flex-col gap-0.5 overflow-hidden text-xs" data-event-face="">
      {face.clash && (
        <span className="sr-only">{`${CLASH_LABELS[face.clash.severity]} with ${face.clash.with.join(", ")}`}</span>
      )}
      <span className="flex min-w-0 items-start gap-1">
        {face.priority && (
          <span data-priority={face.priority} className={face.priority === 1 ? "shrink-0 rounded-sm border-2 border-primary px-0.5 text-xs font-medium" : "shrink-0 rounded-sm border border-muted-foreground/50 px-0.5 text-xs"}>
            {`P${face.priority}`}
          </span>
        )}
        {face.tags.map((tag) => <TagDot key={tag.id} colour={tag.colour} />)}
        <span lang="en" className={`min-w-0 font-medium leading-tight ${CLAMP[lines]} ${tone ? TONE_TITLE[tone] : ""}`}>{face.lensText ?? face.title}</span>
        {shapes.length > 0 && (
          <span className="ml-auto flex shrink-0 gap-0.5" data-card-shapes="">
            {shapes.map((s) => <ShapeIcon key={s.id} shape={s.shape} className={s.complete ? "size-3.5" : "size-3.5 opacity-35"} />)}
          </span>
        )}
      </span>
      {time && <span className={`truncate text-xs tabular-nums ${tone ? TONE_TIME[tone] : "text-foreground/75"}`}>{time}</span>}
      {face.children && face.children.length > 0 && (
        <ol className={face.macro ? "flex flex-col gap-0.5 pl-2" : "flex flex-col gap-px border-l border-foreground/30 pl-1"} aria-label="Linked engagements" data-linked-children="">
          {face.children.map((child) => (
            <li key={child.id} className={face.macro ? "w-fit max-w-full truncate border border-event-linked-edge bg-background px-1.5 text-xs" : "truncate text-xs"}>
              <span className="tabular-nums text-foreground/75">{formatTime(child.start, timeZone)}</span> {child.title}
            </li>
          ))}
        </ol>
      )}
      {face.marks.length > 0 && (
        <span className="flex flex-wrap gap-1">
          {face.marks.map((mark) => (
            <span key={mark} data-mark="" className="rounded-sm bg-background/80 px-1 text-xs text-muted-foreground">
              {mark}
            </span>
          ))}
        </span>
      )}
    </div>
  );
}
