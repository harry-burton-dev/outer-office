// The Calendar's Timeline view, switched to from the header, and the Triage tab
// in the top bar. Triage brackets a clash and its inspector's fixes write the
// office's overlay only.
import { afterEach, describe, expect, test } from "vitest";
import { fireEvent, screen, within } from "@testing-library/react";
import { importApply } from "@/domain/commands";
import { AppProbe, cleanupApp, NOW, probe, renderApp, type Seeder } from "@/app/testing/render-app";
import { idOf, rows } from "@/domain/commands/testing/world";
import { AppFrame } from "@/app/app-frame";
import { CalendarScreen } from "../calendar-screen";

afterEach(cleanupApp);

// Tomorrow, at whole hours after NOW's midnight, so both meetings fall in the week on screen.
const day = NOW.slice(0, 10);
const at = (clock: string) => `${day}T${clock}:00.000Z`;
const meeting = (uid: string, subject: string, from: string, to: string) => ({
  uid, recurrenceId: "", start: at(from), end: at(to), allDay: false, subject, location: "Room 1", organizer: "", categories: "", showAs: "busy", masked: false, sourceModified: "",
  requiredAttendees: "Sam Lee <sam@example.org>",
});
const DIFF = {
  rangeStart: `${day}T00:00:00.000Z`, rangeEnd: `${day}T23:59:00.000Z`,
  added: [meeting("a", "Board pre-meet", "09:00", "10:00"), meeting("b", "Roundtable", "09:30", "11:00"), meeting("c", "Lunch", "12:00", "13:00")],
  changed: [], gone: [], returned: [], unchanged: 0, skippedOlder: 0, droppedPrivate: 0, maskedPrivate: 0,
};

const seed = (s: Seeder) => {
  s.principal("PRINCIPAL-A");
  s.run(importApply, { now: NOW, principal: rows(s.device, "principals")[0]!.id, file: "a.ics", diff: DIFF });
};
/** The app on the Triage tab. */
async function openTriage() {
  const app = await renderApp({ seed, children: <><AppFrame /><AppProbe /></> });
  fireEvent.click(within(screen.getByRole("tablist", { name: "Calendar" })).getByRole("tab", { name: "Triage" }));
  expect(probe().screen).toBe("triage");
  return app;
}
const view = (name: string) => fireEvent.click(within(screen.getByRole("group", { name: "View" })).getByRole("button", { name }));

describe("timeline view", () => {
  test("shows each meeting as a bar that opens it", async () => {
    const app = await renderApp({ seed, children: <><CalendarScreen /><AppProbe /></> });
    view("Timeline");
    fireEvent.click(screen.getByRole("button", { name: /^Lunch,/ }));
    const principal = rows(app.device, "principals")[0]!.id;
    expect(JSON.parse(probe().panel)).toEqual({ kind: "engagement", id: idOf(app.device, "event", principal, "c") });
  });
});

describe("overview", () => {
  test("in the Timeline, three meetings in one half hour collapse into +2 Clashes, which expand inline", async () => {
    const crowded = (s: Seeder) => {
      s.principal("PRINCIPAL-A");
      s.run(importApply, { now: NOW, principal: rows(s.device, "principals")[0]!.id, file: "a.ics", diff: { ...DIFF, added: [...DIFF.added, meeting("d", "Investor call", "09:30", "10:30")] } });
    };
    await renderApp({ seed: crowded, children: <><CalendarScreen /><AppProbe /></> });
    view("Timeline");
    expect(screen.getByRole("button", { name: /^Roundtable,/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Overview" }));
    expect(screen.queryByRole("button", { name: /^Roundtable,/ })).toBeNull();
    const badge = screen.getByRole("button", { name: "+2 Clashes" });
    fireEvent.click(badge);
    expect(screen.getByRole("button", { name: /^Roundtable,/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Investor call,/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Hide clashes" }).getAttribute("aria-expanded")).toBe("true");
  });
});

describe("triage view", () => {
  test("brackets the clash, shows the overlap and attendees, and Keep A sets B quiet", async () => {
    const app = await openTriage();
    const conflict = screen.getByRole("group", { name: "Clash 09:30–10:00" });
    expect(within(conflict).getByText("Board pre-meet")).toBeTruthy();
    expect(within(conflict).getByText("Roundtable")).toBeTruthy();
    const inspector = screen.getByRole("complementary", { name: "Clash inspector" });
    expect(inspector.textContent).toContain("Overlap 09:30–10:00 = 30 min");
    expect(inspector.textContent).toContain("With Sam Lee");
    fireEvent.click(within(inspector).getByRole("button", { name: "Keep A" }));
    const principal = rows(app.device, "principals")[0]!.id;
    const b = idOf(app.device, "event", principal, "b");
    expect(rows(app.device, "overlays").find((o) => o.event === b)).toMatchObject({ quiet: true, held: false });
    expect(screen.queryByRole("group", { name: /^(Soft clash|Clash) / })).toBeNull();
  });

  test("Convert B to hold has the office treat B as a hold; the clash turns soft and stays", async () => {
    const app = await openTriage();
    fireEvent.click(screen.getByRole("button", { name: "Convert B to hold" }));
    const principal = rows(app.device, "principals")[0]!.id;
    const b = idOf(app.device, "event", principal, "b");
    expect(rows(app.device, "overlays").find((o) => o.event === b)).toMatchObject({ held: true, quiet: false });
    const inspector = screen.getByRole("complementary", { name: "Clash inspector" });
    expect(within(inspector).getByRole("status").textContent).toContain("Outlook is unchanged");
    // A held meeting still clashes, softly, so its bracket stays to be settled, in the soft clash colour.
    expect(screen.getByRole("group", { name: "Soft clash 09:30–10:00" }).className).toContain("border-warning");
  });
});
