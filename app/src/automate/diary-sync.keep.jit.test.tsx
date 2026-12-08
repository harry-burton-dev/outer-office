// JiT (OUT-92): in the app, a sync with a meeting it can't read leaves that meeting
// as it was, applies the rest, and the Automate page's run says why; reviewing a
// held-back update on Import honours the same.
import { afterEach, describe, expect, test } from "vitest";
import { fireEvent, screen, within } from "@testing-library/react";
import { AppFrame } from "@/app/app-frame";
import { cleanupApp, renderApp, type Seeder } from "@/app/testing/render-app";
import { rows } from "@/domain/commands/testing/world";
import { MAIN_PAYLOAD, MAIN_PAYLOAD_EVENTS } from "@/import/fixtures/diary-payload";
import { UID } from "@/import/fixtures/outlook-ics";
import type { DiaryEvent } from "@/import/parse-automate";
import { DIARY_INBOX } from "./diary-inbox";
import { graphFile, graphResponse } from "./testing/graph-file";
import { memoryPlainFiles } from "./testing/memory-plain-files";

afterEach(cleanupApp);

const A = `${DIARY_INBOX}/PRINCIPAL-A`;
const FIRST = `${A}/20261019T210000Z.json`;
const LATER = `${A}/20261019T213000Z.json`;
const payloadOf = (events: readonly DiaryEvent[]) => ({ ...MAIN_PAYLOAD, count: events.length, events });
const seed = (s: Seeder) => {
  s.office({ name: "Test Office", timezone: "Europe/London", automate: true });
  s.principal("PRINCIPAL-A");
};

describe("diary sync with a meeting it can't read (JiT)", () => {
  test("the rest is applied, the meeting isn't marked gone, and the run's reason says it was left as it was", async () => {
    const files = memoryPlainFiles("automate", { [FIRST]: graphFile() });
    const app = await renderApp({ seed, plainFiles: files, children: <AppFrame /> });
    await app.tick();
    const events = MAIN_PAYLOAD_EVENTS
      .filter((e) => e.iCalUId !== UID.remoteTeam)
      .map((e) => (e.iCalUId === UID.lunch ? { ...e, timeZone: "Pacific Standard Time" } : e));
    await files.write(LATER, graphFile(payloadOf(events)));
    await app.tick();
    const stored = rows(app.device, "events");
    expect(stored.find((e) => e.uid === UID.remoteTeam)).toMatchObject({ gone: true });
    expect(stored.find((e) => e.uid === UID.lunch)?.gone).not.toBe(true);
    expect(rows(app.device, "flowRuns").at(-1)).toMatchObject({ outcome: "applied", gone: 1, reason: expect.stringMatching(/left as it was/) });
  });

  test("reviewing a held-back update on Import doesn't mark gone a meeting the file couldn't read", async () => {
    const files = memoryPlainFiles("automate", { [FIRST]: graphFile() });
    const app = await renderApp({ seed, plainFiles: files, children: <AppFrame /> });
    await app.tick();
    // Most of the diary is missing (held back), and the lunch is there but unreadable.
    const raw = graphResponse(payloadOf(MAIN_PAYLOAD_EVENTS.filter((e, i) => i < 3 || e.iCalUId === UID.lunch)));
    const value = (raw.value as Record<string, unknown>[]).map((v) => (v.iCalUId === UID.lunch ? { ...v, sensitivity: "secret" } : v));
    await files.write(LATER, JSON.stringify({ ...raw, value }));
    await app.tick();
    expect(rows(app.device, "events").filter((e) => e.gone === true)).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: /^Needs action \d+$/ }));
    const refused = (await screen.findAllByTestId("update")).find((u) => /^Diary file can't be used/.test(u.textContent ?? ""));
    fireEvent.click(within(refused!).getByRole("button", { name: "Open" }));
    fireEvent.click(screen.getByRole("button", { name: "Review this update" }));
    fireEvent.click(screen.getByRole("checkbox", { name: /^Yes, mark \d+ events gone$/ }));
    fireEvent.click(screen.getByRole("button", { name: /^Apply/ }));
    expect(screen.getByRole("status").textContent).toBe("Applied the diary update.");
    const stored = rows(app.device, "events");
    expect(stored.filter((e) => e.gone === true).length).toBeGreaterThan(3);
    expect(stored.find((e) => e.uid === UID.lunch)?.gone).not.toBe(true);
  });
});
