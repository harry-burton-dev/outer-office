// Schedule Update: the chosen principal's syncs, what is new since the user last
// looked, changes that open their meeting, and the look recorded.
import { afterEach, describe, expect, test } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { useRecords } from "@trellis/framework";
import { importApply } from "@/domain/commands";
import { scheduleScope } from "@/domain/commands/schedule";
import { AppProbe, cleanupApp, NOW, probe, renderApp, type Seeder } from "@/app/testing/render-app";
import { idOf, rows } from "@/domain/commands/testing/world";
import { ScheduleScreen } from "../schedule-screen";

afterEach(cleanupApp);

const MEETING = { uid: "m1", recurrenceId: "", start: "2026-11-24T14:00:00.000Z", end: "2026-11-24T15:00:00.000Z", allDay: false, subject: "Budget meeting", location: "", organizer: "", categories: "", showAs: "busy", masked: false, sourceModified: "" };
const DIFF = { rangeStart: "2026-11-01T00:00:00.000Z", rangeEnd: "2026-11-30T00:00:00.000Z", added: [MEETING], changed: [], gone: [], returned: [], unchanged: 0, skippedOlder: 0, droppedPrivate: 0, maskedPrivate: 0 };

const principalOf = (s: Seeder) => rows(s.device, "principals").find((p) => p.code === "PRINCIPAL-A")!.id;

/** The screen for PRINCIPAL-A, found once seeded. */
function ForPrincipalA() {
  const id = useRecords("principals").find((p) => p.code === "PRINCIPAL-A")?.id;
  return id ? <ScheduleScreen principalId={id} /> : null;
}

const seed = (at: string) => (s: Seeder) => {
  s.principal("PRINCIPAL-A");
  s.run(importApply, { now: at, principal: principalOf(s), file: "a.ics", diff: DIFF });
};

describe("schedule update screen", () => {
  test("shows a sync since the user last looked, opens its meeting, and records the look", async () => {
    const app = await renderApp({ seed: seed(NOW), children: <><ForPrincipalA /><AppProbe /></> });
    const principal = principalOf(app.seed);
    expect(screen.getByText(/^New since you last looked/)).toBeTruthy();
    expect(screen.getByText("1 new")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /New: Budget meeting/ }));
    expect(JSON.parse(probe().panel)).toEqual({ kind: "engagement", id: idOf(app.device, "event", principal, "m1") });
    await waitFor(() => expect(rows(app.device, "seen").find((r) => r.scope === scheduleScope(principal))?.at).toBe(NOW));
  });

  test("a sync from before the last look sits behind Show earlier", async () => {
    await renderApp({ seed: seed("2026-10-01T09:00:00.000Z"), children: <ForPrincipalA /> });
    expect(screen.getByText(/^Nothing new since you last looked/)).toBeTruthy();
    expect(screen.queryByText(/New: Budget meeting/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show earlier (1)" }));
    expect(screen.getByText(/New: Budget meeting/)).toBeTruthy();
  });

  test("says so when the diary has never been synced", async () => {
    await renderApp({ seed: (s) => s.principal("PRINCIPAL-A"), children: <ForPrincipalA /> });
    expect(screen.getByRole("heading", { name: "No syncs or imports yet" })).toBeTruthy();
  });
});
