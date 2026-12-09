// The Calendar as a list: the principal's meetings in a table, with search, a date
// range, a filter on the office's side, and a sort. A row opens its meeting.
import { useMemo, useState } from "react";
import { useRecords } from "@trellis/framework";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useApp } from "@/app/app-state";
import { EmptyState } from "@/app/ui";
import { ToolbarTitle } from "@/components/event-calendar-toolbar";
import { formatDay, formatTime } from "@/domain/dates";
import { useChrome } from "./chrome";
import { DEFAULT_FILTER, filterRows, listRows, SHOWS, SORTS, WHENS, type ListFilter, type ListRow } from "./event-list-model";

const PAGE_SIZE = 200;

interface ChoiceProps<T extends string> {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange(value: T): void;
}

function Choice<T extends string>({ label, options, value, onChange }: ChoiceProps<T>) {
  return (
    <Select items={options} value={value} onValueChange={(next: unknown) => { const found = options.find((o) => o.value === next); if (found) onChange(found.value); }}>
      <SelectTrigger aria-label={label} className="w-44">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** The office's side in words: "Clashes with Lunch · 2 prep cards · 1 open task · Notes". */
const officeText = (r: ListRow): string =>
  [
    r.clashesWith.length > 0 && `Clashes with ${r.clashesWith.join(", ")}`,
    r.prepCards > 0 && `${r.prepCards} prep card${r.prepCards === 1 ? "" : "s"}`,
    r.openTasks > 0 && `${r.openTasks} open task${r.openTasks === 1 ? "" : "s"}`,
    r.notes && "Notes",
  ].filter(Boolean).join(" · ");

const statusText = (r: ListRow): string => (r.cancelled ? "Cancelled" : [r.flagged && "Flagged", r.moved && "Moved"].filter(Boolean).join(", "));

function Line({ row }: { row: ListRow }) {
  const { timezone, openPanel } = useApp();
  const open = () => openPanel({ kind: "engagement", id: row.id });
  return (
    <TableRow onClick={open} className="cursor-pointer">
      <TableCell className="whitespace-nowrap">
        {formatDay(row.start, timezone)}, {row.allDay ? "all day" : `${formatTime(row.start, timezone)} to ${formatTime(row.end, timezone)}`}
      </TableCell>
      <TableCell className="max-w-72 truncate">
        <button type="button" className="max-w-full truncate rounded-sm text-left outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50" onClick={(e) => { e.stopPropagation(); open(); }}>
          {row.title}
        </button>
      </TableCell>
      <TableCell className="max-w-48 truncate">{row.location}</TableCell>
      <TableCell className="max-w-96 truncate text-muted-foreground">{officeText(row)}</TableCell>
      <TableCell className="text-muted-foreground">{statusText(row)}</TableCell>
    </TableRow>
  );
}

export function EventList({ principalId }: { principalId: string }) {
  const { line, switcher } = useChrome();
  const { timezone, now } = useApp();
  const [events, overlays, cards, tasks] = [useRecords("events"), useRecords("overlays"), useRecords("cards"), useRecords("tasks")];
  const [filter, setFilter] = useState<ListFilter>(DEFAULT_FILTER);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const all = useMemo(() => listRows({ principal: principalId, events, overlays, cards, tasks, zone: timezone }), [principalId, events, overlays, cards, tasks, timezone]);
  const rows = useMemo(() => filterRows(all, filter, now), [all, filter, now]);
  const change = (next: Partial<ListFilter>) => {
    setFilter({ ...filter, ...next });
    setLimit(PAGE_SIZE);
  };
  return (
    <div className="flex min-h-0 flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Input type="search" aria-label="Search meetings" placeholder="Search title or place" className="w-64" value={filter.search} onChange={(e) => change({ search: e.target.value })} />
        <Choice label="Dates" options={WHENS} value={filter.when} onChange={(when) => change({ when })} />
        <Choice label="Show" options={SHOWS} value={filter.show} onChange={(show) => change({ show })} />
        <Choice label="Sort" options={SORTS} value={filter.sort} onChange={(sort) => change({ sort })} />
        <span className="text-sm text-muted-foreground">{rows.length} of {all.length}</span>
        <div className="ml-auto flex items-center gap-2">
          {line && <ToolbarTitle line={line} />}
          {switcher}
        </div>
      </div>
      {rows.length === 0 ? (
        <EmptyState title="No meetings match" body="Change the search or filters to see more." />
      ) : (
        <>
          <Table aria-label="Meetings">
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Meeting</TableHead>
                <TableHead>Place</TableHead>
                <TableHead>Office</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.slice(0, limit).map((r) => <Line key={r.id} row={r} />)}
            </TableBody>
          </Table>
          {rows.length > limit && (
            <div><Button variant="outline" onClick={() => setLimit(limit + PAGE_SIZE)}>Show more</Button></div>
          )}
        </>
      )}
    </div>
  );
}
