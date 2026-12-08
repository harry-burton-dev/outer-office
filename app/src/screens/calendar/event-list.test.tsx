// The Calendar's List view: switched to from the header, searchable, and a row opens its meeting.
import { afterEach, describe, expect, test } from "vitest";
import { fireEvent, screen, within } from "@testing-library/react";
import { importApply } from "@/domain/commands";
import { AppProbe, cleanupApp, NOW, probe, renderApp, type Seeder } from "@/app/testing/render-app";
import { idOf, rows } from "@/domain/commands/testing/world";
import { CalendarScreen } from "../calendar-screen";

afterEach(cleanupApp);

const at = (days: number, hour: number) => new Date(Date.parse(NOW) + days * 86_400_000 + hour * 3_600_000).toISOString();
const meeting = (uid: string, subject: string, days: number) => ({
  uid, recurrenceId: "", start: at(days, 0), end: at(days, 1), allDay: false, subject, location: "Room 1", organizer: "", categories: "", showAs: "busy", masked: false, sourceModified: "",
});
const DIFF = { rangeStart: at(-30, 0), rangeEnd: at(30, 0), added: [meeting("m1", "Budget meeting", 1), meeting("m2", "Press call", 2), meeting("m3", "Old review", -3)], changed: [], gone: [], returned: [], unchanged: 0, skippedOlder: 0, droppedPrivate: 0, maskedPrivate: 0 };

const seed = (s: Seeder) => {
  s.principal("PRINCIPAL-A");
  s.run(importApply, { now: NOW, principal: rows(s.device, "principals")[0]!.id, file: "a.ics", diff: DIFF });
};

const meetings = () => within(screen.getByRole("table", { name: "Meetings" })).getAllByRole("row").slice(1).map((r) => within(r).getAllByRole("cell")[1]!.textContent);

describe("calendar list view", () => {
  test("lists upcoming meetings, narrows by search, and opens a meeting", async () => {
    const app = await renderApp({ seed, children: <><CalendarScreen /><AppProbe /></> });
    fireEvent.click(within(screen.getByRole("group", { name: "View" })).getByRole("button", { name: "List" }));
    expect(meetings()).toEqual(["Budget meeting", "Press call"]);
    fireEvent.change(screen.getByRole("searchbox", { name: "Search meetings" }), { target: { value: "press" } });
    expect(meetings()).toEqual(["Press call"]);
    fireEvent.click(screen.getByRole("button", { name: "Press call" }));
    const principal = rows(app.device, "principals")[0]!.id;
    expect(JSON.parse(probe().panel)).toEqual({ kind: "engagement", id: idOf(app.device, "event", principal, "m2") });
  });
});
