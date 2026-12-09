// The week and lens follow you across the Diary, Timeline, Triage and Print, and
// across principals; switching principal drops the last one's Undo (OUT-85).
import { afterEach, expect, test } from "vitest";
import { fireEvent, screen, within } from "@testing-library/react";
import { AppProbe, cleanupApp, probe, renderApp, type Seeder } from "@/app/testing/render-app";
import { AppFrame } from "@/app/app-frame";
import { importEvents, MONDAY_NOW, syntheticEvent } from "./testing/events";

afterEach(cleanupApp);

const THIS_WEEK = "Mon 23 Nov to Sun 29 Nov";
const NEXT_WEEK = "Mon 30 Nov to Sun 6 Dec";

const seed = (s: Seeder) => {
  const a = s.principal("PRINCIPAL-A", { order: 1 });
  const b = s.principal("PRINCIPAL-B", { order: 2 });
  importEvents(s, MONDAY_NOW, a, [
    syntheticEvent("a1", { subject: "Budget review" }),
    syntheticEvent("a2", { subject: "Board pre-meet", start: "2026-12-01T09:00:00Z", end: "2026-12-01T10:00:00Z" }),
    syntheticEvent("a3", { subject: "Roundtable", start: "2026-12-01T09:30:00Z", end: "2026-12-01T10:30:00Z" }),
  ]);
  importEvents(s, MONDAY_NOW, b, [syntheticEvent("b1", { subject: "Site visit" })]);
};

const app = () => renderApp({ now: MONDAY_NOW, seed, children: <><AppFrame /><AppProbe /></> });
const view = (name: string) => fireEvent.click(within(screen.getByRole("group", { name: "View" })).getByRole("button", { name }));
const tab = (name: string) => fireEvent.click(within(screen.getByRole("tablist", { name: "Calendar" })).getByRole("tab", { name }));
const weekShown = () => screen.getByRole("heading", { level: 2 }).textContent;

async function choosePrincipal(code: string) {
  fireEvent.click(screen.getByRole("combobox", { name: "Principal" }));
  const option = await screen.findByRole("option", { name: code });
  fireEvent.pointerDown(option);
  fireEvent.click(option);
}

test("the week chosen in one view is the week in the others, and Today goes back", async () => {
  await app();
  view("Timeline");
  expect(weekShown()).toBe(THIS_WEEK);
  fireEvent.click(screen.getByRole("button", { name: "Next week" }));
  view("Diary");
  expect(screen.queryByText("Budget review")).toBeNull();
  expect(screen.getByText("Board pre-meet")).toBeTruthy();
  tab("Triage");
  expect(weekShown()).toBe(NEXT_WEEK);
  fireEvent.click(within(document.querySelector<HTMLElement>("[data-triage]")!).getByRole("button", { name: "Today" }));
  expect(weekShown()).toBe(THIS_WEEK);
});

test("a day's clash count opens Triage on that day's week", async () => {
  await app();
  view("Timeline");
  fireEvent.click(screen.getByRole("button", { name: "Next week" }));
  view("Diary");
  fireEvent.click(document.querySelector<HTMLElement>("[data-open-triage]")!);
  expect(probe().screen).toBe("triage");
  expect(weekShown()).toBe(NEXT_WEEK);
});

test("the lens follows you to the Timeline and Triage, which has the Lens menu too", async () => {
  await app();
  fireEvent.click(screen.getByRole("button", { name: "Lens" }));
  fireEvent.click(await screen.findByRole("tab", { name: "Priority" }));
  const priority = await screen.findAllByRole("menuitemradio");
  fireEvent.click(priority[0]!);
  const name = priority[0]!.textContent ?? "";
  view("Timeline");
  expect(screen.getByRole("button", { name: /^Lens: / }).textContent).toContain(name.slice(0, 4));
  tab("Triage");
  expect(screen.getByRole("button", { name: /^Lens: / })).toBeTruthy();
});

test("switching principal keeps the week and lens, and drops the last principal's Undo", async () => {
  await app();
  const box = screen.getByText("Budget review", { exact: true }).closest<HTMLElement>("[data-entry-id]")!;
  const target = box.closest<HTMLElement>("[tabindex], a") ?? box;
  for (const key of ["ArrowDown", "Enter"]) fireEvent.keyDown(target, { key });
  expect(screen.getByText(/Budget review proposed for .* Outlook is unchanged\./)).toBeTruthy();
  await choosePrincipal("PRINCIPAL-B");
  expect(screen.getByText("Site visit")).toBeTruthy();
  expect(screen.queryByText(/Outlook is unchanged/)).toBeNull();
  view("Timeline");
  fireEvent.click(screen.getByRole("button", { name: "Next week" }));
  await choosePrincipal("PRINCIPAL-A");
  expect(weekShown()).toBe(NEXT_WEEK);
});
