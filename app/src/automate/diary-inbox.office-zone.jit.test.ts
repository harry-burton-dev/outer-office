// @vitest-environment node
// scanDiaryInbox hands the office's zone to the reader, so a series with a Windows zone name keeps the office's wall-clock time.
import { expect, test } from "vitest";
import { DIARY_INBOX, scanDiaryInbox } from "./diary-inbox";
import { memoryPlainFiles } from "./testing/memory-plain-files";

const at = (dateTime: string) => ({ dateTime, timeZone: "UTC" });
const SERIES = "040000008200E00074C5B7101A82E00800000000D0E1C4B2F25ADB01000000000000000010000000A1B2C3D4E5F60718293A4B5C6D7E8F90";

test("a 09:00 London series from an /events file is still at 09:00 London after the October clock change", async () => {
  const master = {
    id: "AAMk-master", iCalUId: SERIES, type: "seriesMaster", showAs: "busy", sensitivity: "normal", isAllDay: false, isCancelled: false,
    lastModifiedDateTime: "2026-09-01T09:00:00Z", subject: "Weekly review",
    start: at("2026-09-07T08:00:00.0000000"), end: at("2026-09-07T09:00:00.0000000"),
    recurrence: {
      pattern: { type: "weekly", interval: 1, daysOfWeek: ["monday"], firstDayOfWeek: "sunday" },
      range: { type: "noEnd", startDate: "2026-09-07", recurrenceTimeZone: "GMT Standard Time" },
    },
  };
  const file = JSON.stringify({ "@odata.context": "https://graph.microsoft.com/v1.0/$metadata#users('a')/calendar/events", value: [master] });
  const files = memoryPlainFiles("automate", { [`${DIARY_INBOX}/PRINCIPAL-A/20261019T090000Z.json`]: file });
  const [entry] = await scanDiaryInbox(files, new Map(), "Europe/London");
  if (!entry?.ok) throw new Error(entry ? entry.reason : "no entry");
  const starts = entry.update.payload.events.map((e) => e.start);
  expect(starts).toContain("2026-10-19T08:00:00.000Z");
  expect(starts).toContain("2026-10-26T09:00:00.000Z");
});
