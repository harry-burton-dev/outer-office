// The harness page (see vite.config.js): CalendarScreen on the in-memory world, with
// seven one-hour meetings a day, Monday to Friday of the current week, for one principal.
// With ?app, the whole app frame on the three synthetic diaries (eight weeks each), with
// the sync tick every second as the host runs it, to time screen switches.
import { createRoot } from "react-dom/client";
import { DataProvider } from "@trellis/framework";
import css from "@/index.css?inline";
import { ShellProvider } from "../../../../framework/runtime/shell/provider";
import { SessionContext, type TrellisSession } from "../../../../framework/runtime/shell/context";
import { fakeEngine } from "../../../../framework/runtime/shell/test/helpers/fake-engine";
import { makeTestWorld, ok, rows } from "@/domain/commands/testing/world";
import { toStored } from "@/screens/import/import-model";
import { importApply, officeSave, principalSave } from "@/domain/commands";
import type { ImportedEvent } from "@/import/types";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppProvider } from "@/app/app-state";
import { CalendarScreen } from "@/screens/calendar-screen";
import { syntheticEvent } from "@/screens/calendar/testing/events";
import { AppFrame } from "@/app/app-frame";
import { memoryPlainFiles } from "@/automate/testing/memory-plain-files";
import { diffImport } from "@/import/diff";
import { parseIcs } from "@/import/parse-ics";
import { syntheticDiaries } from "@/import/testing/synthetic-diaries";

const style = document.createElement("style");
style.textContent = css;
document.head.append(style);

const now = new Date().toISOString();
const whole = new URLSearchParams(location.search).has("app");
const world = await makeTestWorld();
const device = await world.device("user-a");
ok(device, officeSave, { now, name: "Harness office", timezone: whole ? "Europe/London" : "UTC", dayStart: "08:00", dayEnd: "18:00", privatePolicy: "mask", ...(whole && { automate: true }) });
const principal = ok(device, principalSave, { now, code: "PRINCIPAL-A", title: "Principal A" });

const monday = new Date();
monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
const at = (day: number, hour: number): string => {
  const d = new Date(monday);
  d.setUTCDate(d.getUTCDate() + day);
  d.setUTCHours(hour, 0, 0, 0);
  return d.toISOString();
};
const added: ImportedEvent[] = [];
for (let day = 0; day < 5; day++) {
  for (const hour of [9, 10, 11, 13, 14, 15, 16]) added.push(syntheticEvent(`e${day}-${hour}`, { start: at(day, hour), end: at(day, hour + 1), subject: `Meeting ${day}-${hour}` }));
}
if (whole) {
  const ids: Record<string, string> = { "PRINCIPAL-A": principal };
  for (const code of ["PRINCIPAL-B", "PRINCIPAL-C"]) ids[code] = ok(device, principalSave, { now, code, title: code });
  const window = { timeZone: "Europe/London", windowStart: at(-60, 0), windowEnd: at(90, 0), privatePolicy: "mask" as const };
  // Each diary as first imported yesterday, then its update file as this morning's Outlook sync,
  // so Schedule Update has moves, cancellations and new meetings to show.
  const files = syntheticDiaries(new Date());
  const yesterday = new Date(Date.now() - 86_400_000).toISOString();
  for (const [code, id] of Object.entries(ids)) {
    const base = files.find((f) => f.fileName === `${code}.ics`);
    const update = files.find((f) => f.fileName === `${code}-update.ics`);
    const sync = (text: string) => {
      const parsed = parseIcs(text, window);
      return { ...parsed, events: parsed.events.map((e) => ({ ...e, source: "automate" as const })) };
    };
    if (base) ok(device, importApply, { now: yesterday, principal: id, file: "Power Automate sync", diff: diffImport([], sync(base.text)) });
    if (update) ok(device, importApply, { now, principal: id, file: "Power Automate sync", diff: diffImport(toStored(rows(device, "events"), id), sync(update.text)) });
  }
} else {
  ok(device, importApply, {
    now, principal, file: "harness.ics",
    diff: { rangeStart: at(-7, 0), rangeEnd: at(14, 0), added, changed: [], gone: [], returned: [], unchanged: 0, skippedOlder: 0, droppedPrivate: 0, maskedPrivate: 0 },
  });
}
const files = memoryPlainFiles("automate");
const listeners = new Set<() => void | Promise<void>>();
if (whole) setInterval(() => { for (const listener of listeners) void listener(); }, 1000);

const session: TrellisSession = {
  user: { id: "user-a", name: "User A" }, deviceId: "harness", folder: "Harness", version: "0.0.0-harness", builtAt: now,
  openInvite: () => undefined,
  plainFiles: () => files,
  onTick: (listener) => { listeners.add(listener); return () => void listeners.delete(listener); },
};

createRoot(document.getElementById("root")!).render(
  <ShellProvider engine={fakeEngine()}>
    <DataProvider data={device.data}>
      <SessionContext.Provider value={session}>
        <TooltipProvider>
          <AppProvider>
            {whole ? <AppFrame /> : <div style={{ height: "100vh" }}><CalendarScreen /></div>}
          </AppProvider>
        </TooltipProvider>
      </SessionContext.Provider>
    </DataProvider>
  </ShellProvider>,
);
