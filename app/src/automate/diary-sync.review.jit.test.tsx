// Reviewing a held-back diary sync on the Import screen (OUT-92), beyond the author's own cases.
import { afterEach, describe, expect, test } from "vitest";
import { fireEvent, screen, within } from "@testing-library/react";
import { AppFrame } from "@/app/app-frame";
import { cleanupApp, renderApp, type Seeder } from "@/app/testing/render-app";
import { rows } from "@/domain/commands/testing/world";
import { MAIN_PAYLOAD, MAIN_PAYLOAD_EVENTS } from "@/import/fixtures/diary-payload";
import type { DiaryEvent } from "@/import/parse-automate";
import { DIARY_INBOX } from "./diary-inbox";
import { graphFile } from "./testing/graph-file";
import { memoryPlainFiles } from "./testing/memory-plain-files";

afterEach(cleanupApp);

const A = `${DIARY_INBOX}/PRINCIPAL-A`;
const NEWEST = `${A}/20261019T210000Z.json`;
const payloadOf = (events: readonly DiaryEvent[]) => ({ ...MAIN_PAYLOAD, count: events.length, events });

function seed(s: Seeder) {
  s.office({ name: "Test Office", timezone: "Europe/London", automate: true });
  s.principal("PRINCIPAL-A");
}

async function openDiaryAlert() {
  fireEvent.click(screen.getByRole("button", { name: /^Needs action \d+$/ }));
  const update = (await screen.findAllByTestId("update")).find((u) => /^Diary file can't be used/.test(u.textContent ?? ""));
  fireEvent.click(within(update!).getByRole("button", { name: "Open" }));
}

describe("reviewing a held-back diary sync", () => {
  test("a file that couldn't be read offers no Review this update", async () => {
    const files = memoryPlainFiles("automate", { [NEWEST]: JSON.stringify({ error: { code: "ErrorAccessDenied", message: "Access is denied." } }) });
    const app = await renderApp({ seed, plainFiles: files, children: <AppFrame /> });
    await app.tick();
    fireEvent.click(screen.getByRole("button", { name: /^Needs action \d+$/ }));
    fireEvent.click(within(await screen.findByTestId("update")).getByRole("button", { name: "Open" }));
    expect(screen.getByRole("alert").textContent).toContain("Access is denied");
    expect(screen.queryByRole("button", { name: "Review this update" })).toBeNull();
  });

  test("once applied from Import, the update is used up: the alert goes and the next tick applies nothing more", async () => {
    const files = memoryPlainFiles("automate", { [NEWEST]: graphFile() });
    const app = await renderApp({ seed, plainFiles: files, children: <AppFrame /> });
    await app.tick();
    const HELD = `${A}/20261019T213000Z.json`;
    await files.write(HELD, graphFile(payloadOf(MAIN_PAYLOAD_EVENTS.slice(0, 3))));
    await app.tick();
    expect(rows(app.device, "imports")).toHaveLength(1);
    await openDiaryAlert();
    fireEvent.click(screen.getByRole("button", { name: "Review this update" }));
    fireEvent.click(screen.getByRole("checkbox", { name: /^Yes, mark \d+ events gone$/ }));
    fireEvent.click(screen.getByRole("button", { name: /^Apply/ }));
    expect(screen.getByRole("status").textContent).toBe("Applied the diary update.");
    expect(rows(app.device, "imports")).toHaveLength(2);
    await app.tick();
    await app.tick();
    expect(files.files.has(HELD)).toBe(false);
    expect(rows(app.device, "imports")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByRole("button", { name: "Review this update" })).toBeNull();
    expect(screen.queryByText(/The latest diary update can't be used/)).toBeNull();
  });
});
