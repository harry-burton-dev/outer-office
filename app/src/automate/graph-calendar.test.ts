// @vitest-environment node
import { describe, expect, test } from "vitest";
import { MAIN_PAYLOAD, MAIN_PAYLOAD_EVENTS, MASTER_ID } from "@/import/fixtures/diary-payload";
import { UID } from "@/import/fixtures/outlook-ics";
import { parseAutomate } from "@/import/parse-automate";
import type { ImportedEvent } from "@/import/types";
import { readGraphCalendar, stampOf, windowOf } from "./graph-calendar";
import { graphResponse } from "./testing/graph-file";

const MASK = { timeZone: "Europe/London", privatePolicy: "mask" } as const;
const NAME = "20261019T090000Z.json";

describe("readGraphCalendar", () => {
  test("Graph's raw response gives the same events as the .ics file of the same diary", () => {
    const read = readGraphCalendar(graphResponse(), "PRINCIPAL-A", NAME);
    if (!read.ok) throw new Error(read.reason);
    // The raw response also carries what the widened $select adds (OUT-83); everything else agrees.
    const shared = ({ raw: _r, outlookId: _id, organizerAddress: _o, locationType: _l, ...rest }: ImportedEvent) => rest;
    expect(parseAutomate(read.payload, MASK).events.map(shared)).toEqual(parseAutomate(MAIN_PAYLOAD, MASK).events.map(shared));
  });

  test("a series' UID is its occurrences' iCalUId with the instance date zeroed", () => {
    const read = readGraphCalendar(graphResponse(), "PRINCIPAL-A", NAME);
    expect(read.ok && read.payload.masters).toEqual([
      { id: MASTER_ID.weeklyReview, iCalUId: UID.weeklyReview },
      { id: MASTER_ID.standUp, iCalUId: UID.standUp },
      { id: MASTER_ID.projectSync, iCalUId: UID.projectSync },
    ]);
  });

  test("a series whose occurrences don't share one UID is keyed by its Graph id", () => {
    const raw = graphResponse({ ...MAIN_PAYLOAD, masters: [] });
    const read = readGraphCalendar(raw, "PRINCIPAL-A", NAME);
    expect(read.ok && read.payload.masters?.find((m) => m.id === MASTER_ID.standUp)).toEqual({ id: MASTER_ID.standUp, iCalUId: `graph-series:${MASTER_ID.standUp}` });
  });

  test("the window is 7 days before the run's UTC day to 60 days after, from the file's name", () => {
    expect(stampOf("20261019T213000Z (1).json")).toBe("2026-10-19T21:30:00Z");
    expect(windowOf("2026-10-19T21:30:00Z")).toEqual({ windowStart: "2026-10-12T00:00:00.000Z", windowEnd: "2026-12-18T00:00:00.000Z" });
    const read = readGraphCalendar(graphResponse(), "PRINCIPAL-A", NAME);
    expect(read.ok && [read.payload.windowStart, read.payload.count]).toEqual(["2026-10-12T00:00:00.000Z", MAIN_PAYLOAD_EVENTS.length]);
  });

  test("reads Graph's location, organizer and missing subject", () => {
    const [first] = graphResponse().value as Record<string, unknown>[];
    const event = { ...first, subject: undefined, location: { displayName: "Room 9" }, organizer: { emailAddress: { name: "", address: "sam@example.invalid" } } };
    const read = readGraphCalendar({ value: [event] }, "PRINCIPAL-A", NAME);
    expect(read.ok && read.payload.events[0]).toMatchObject({ subject: "", location: "Room 9", organizer: "sam@example.invalid" });
  });

  test.each([
    ["notes.json", { value: [] }, "is not the time the flow ran"],
    [NAME, { error: { code: "ErrorAccessDenied", message: "Access is denied." } }, "error from Outlook: Access is denied"],
    [NAME, { items: [] }, "not a list of Outlook events. Check that Create file's content is the Body"],
    [NAME, { value: [{ ...(graphResponse().value[0] as object), type: undefined }] }, "no type. Check the $select"],
    [NAME, { value: [{ ...(graphResponse().value[0] as object), start: "2026-10-12T08:00:00" }] }, "no start or end"],
    [NAME, { value: [{ ...(graphResponse().value[0] as object), sensitivity: "secret" }] }, "sensitivity"],
  ])("refuses %s %j, saying why", (name, value, reason) => {
    const read = readGraphCalendar(value, "PRINCIPAL-A", name);
    expect(read.ok).toBe(false);
    expect(!read.ok && read.reason).toContain(reason);
  });

  test("one event it can't read is left as it was, and the rest is used", () => {
    const raw = graphResponse();
    const [bad, ...good] = raw.value as Record<string, unknown>[];
    const read = readGraphCalendar({ ...raw, value: [{ ...bad, sensitivity: "secret" }, ...good] }, "PRINCIPAL-A", NAME);
    if (!read.ok) throw new Error(read.reason);
    expect(read.payload.events).toHaveLength(good.length);
    expect(read.payload.keep).toEqual([bad!.seriesMasterId ? read.payload.masters?.find((m) => m.id === bad!.seriesMasterId)?.iCalUId : bad!.iCalUId]);
    expect(read.note).toMatch(/^1 meeting was left as it was: an event's sensitivity/);
  });
});

describe("a diary Outlook sent in pages (OUT-92)", () => {
  const NEXT = "https://graph.microsoft.com/v1.0/users/a/calendar/calendarView?$top=999&$skip=999";
  const byStart = (value: unknown[]) => [...(value as { start: { dateTime: string } }[])].sort((a, b) => a.start.dateTime.localeCompare(b.start.dateTime));

  test("a first page in date order is used up to the day before its last event's day, and says so", () => {
    const value = byStart(graphResponse().value);
    const last = (value[value.length - 1] as { start: { dateTime: string } }).start.dateTime;
    const read = readGraphCalendar({ value, "@odata.nextLink": NEXT }, "PRINCIPAL-A", NAME);
    if (!read.ok) throw new Error(read.reason);
    const end = new Date(Date.parse(`${last.slice(0, 10)}T00:00:00Z`) - 86_400_000).toISOString();
    expect(read.payload.windowEnd).toBe(end);
    expect(read.note).toContain(`first ${value.length} events, so only the days before ${end.slice(0, 10)} were updated`);
    const parsed = parseAutomate(read.payload, MASK);
    expect(parsed.rangeEnd).toBe(end);
    expect(parsed.events.every((e) => e.start < end)).toBe(true);
  });

  test("a first page the app can't place is used whole, marks nothing gone, and asks for the fix", () => {
    const value = byStart(graphResponse().value).reverse();
    const read = readGraphCalendar({ value, "@odata.nextLink": NEXT }, "PRINCIPAL-A", NAME);
    if (!read.ok) throw new Error(read.reason);
    expect([read.payload.events.length, read.payload.keep]).toEqual([value.length, "all"]);
    expect(read.note).toMatch(/not in date order.*\$orderby=start\/dateTime.*nothing is marked gone/);
    const empty = readGraphCalendar({ value: [], "@odata.nextLink": NEXT }, "PRINCIPAL-A", NAME);
    expect(empty.ok && [empty.payload.keep, empty.note]).toEqual(["all", expect.stringContaining("too few to cover a whole day")]);
  });

  test("a file with no next page uses the whole window and has no note", () => {
    const read = readGraphCalendar(graphResponse(), "PRINCIPAL-A", NAME);
    expect(read.ok && [read.payload.windowEnd, read.note]).toEqual(["2026-12-18T00:00:00.000Z", undefined]);
  });
});

describe("the widened $select (OUT-83)", () => {
  const item = (over: Record<string, unknown>) => {
    const raw = graphResponse();
    const first = { ...(raw.value[0] as Record<string, unknown>), ...over };
    return { ...raw, value: [first] };
  };
  const readOne = (over: Record<string, unknown>) => {
    const read = readGraphCalendar(item(over), "PRINCIPAL-A", NAME);
    if (!read.ok) throw new Error(read.reason);
    return parseAutomate(read.payload, MASK).events[0];
  };
  const widened = {
    id: "AAMk1", importance: "high", createdDateTime: "2026-10-01T08:00:00.1234567Z",
    responseStatus: { response: "tentativelyAccepted", time: "2026-10-02T08:00:00Z" },
    isOnlineMeeting: true, onlineMeetingProvider: "teamsForBusiness", onlineMeeting: { joinUrl: "https://teams.example/j/1" },
    hasAttachments: true, webLink: "https://outlook.example/item/1", isOrganizer: false, responseRequested: true, allowNewTimeProposals: true,
    body: { contentType: "text", content: "Agenda\r\n1. <b>Budget</b>" },
  };

  test("every new field is read, and raw is the item as Graph sent it", () => {
    const e = readOne(widened);
    expect(e).toMatchObject({
      source: "automate", outlookId: "AAMk1", importance: "high", created: "2026-10-01T08:00:00.000Z", response: "tentative",
      online: true, onlineProvider: "teamsForBusiness", joinUrl: "https://teams.example/j/1", hasAttachments: true,
      webLink: "https://outlook.example/item/1", isOrganizer: false, responseRequested: true, allowNewTimeProposals: true,
      body: "Agenda\n1. <b>Budget</b>", locationType: "default",
    });
    expect(JSON.parse(e?.raw ?? "")).toMatchObject({ id: "AAMk1", webLink: "https://outlook.example/item/1" });
  });

  test("an HTML body, sent when the Prefer header is missing, is stored as its text", () => {
    const e = readOne({ body: { contentType: "html", content: "<html><body><p>Hello &amp; welcome</p><script>x()</script><div>Line 2</div></body></html>" } });
    expect(e?.body).toBe("Hello & welcome\nLine 2");
  });

  test("a masked item keeps no body, raw, link or people", () => {
    const e = readOne({ ...widened, sensitivity: "private" });
    expect(e).toMatchObject({ masked: true, body: "", raw: "", webLink: "", joinUrl: "", attendees: "[]", organizerAddress: "", sensitivity: "private" });
  });

  test("a field the flow didn't ask for is left out, so the stored value is kept", () => {
    const e = readOne({});
    expect(e?.body).toBeUndefined();
    expect(e?.webLink).toBeUndefined();
    expect(e?.response).toBeUndefined();
  });
});

describe("a file of Graph's /events list, not calendarView", () => {
  const SERIES = "040000008200E00074C5B7101A82E00800000000D0E1C4B2F25ADB01000000000000000010000000A1B2C3D4E5F60718293A4B5C6D7E8F90";
  const base = { showAs: "busy", sensitivity: "normal", isAllDay: false, isCancelled: false, lastModifiedDateTime: "2026-10-01T09:00:00Z", subject: "Weekly review" };
  const at = (dateTime: string) => ({ dateTime, timeZone: "UTC" });
  const recurrence = { pattern: { type: "weekly", interval: 1, daysOfWeek: ["monday"], firstDayOfWeek: "sunday" }, range: { type: "noEnd", startDate: "2026-09-07", recurrenceTimeZone: "GMT Standard Time" } };
  const master = { ...base, id: "AAMk-master", iCalUId: SERIES, type: "seriesMaster", start: at("2026-09-07T08:00:00.0000000"), end: at("2026-09-07T09:00:00.0000000"), recurrence };
  const single = (id: string, start: string, end: string) => ({ ...base, id, iCalUId: `uid-${id}`, type: "singleInstance", subject: id, start: at(start), end: at(end) });
  const list = (extra: object = {}) => ({ "@odata.context": "https://graph.microsoft.com/v1.0/$metadata#users('a')/calendar/events", value: [master, single("old", "2020-01-06T10:00:00.0000000", "2020-01-06T11:00:00.0000000"), single("budget", "2026-11-04T10:00:00.0000000", "2026-11-04T11:00:00.0000000")], ...extra });

  /** The same diary as calendarView gives it: each Monday's occurrence, with its own iCalUId and original start. */
  const mondays = ["2026-10-12T08:00", "2026-10-19T08:00", "2026-10-26T09:00", "2026-11-02T09:00", "2026-11-09T09:00", "2026-11-16T09:00", "2026-11-23T09:00", "2026-11-30T09:00", "2026-12-07T09:00", "2026-12-14T09:00"];
  const occurrence = (start: string) => {
    const end = new Date(Date.parse(`${start}:00Z`) + 3_600_000).toISOString().slice(0, 16);
    const day = start.slice(0, 10).split("-").map(Number) as [number, number, number];
    const uid = `${SERIES.slice(0, 32)}${day[0].toString(16).toUpperCase().padStart(4, "0")}${day[1].toString(16).toUpperCase().padStart(2, "0")}${day[2].toString(16).toUpperCase().padStart(2, "0")}${SERIES.slice(40)}`;
    return { ...base, id: `occ-${start}`, iCalUId: uid, type: "occurrence", seriesMasterId: "AAMk-master", originalStart: `${start}:00Z`, start: at(`${start}:00.0000000`), end: at(`${end}:00.0000000`) };
  };
  const view = { value: [...mondays.map(occurrence), single("budget", "2026-11-04T10:00:00.0000000", "2026-11-04T11:00:00.0000000")].sort((a, b) => a.start.dateTime.localeCompare(b.start.dateTime)) };
  const keyed = ({ uid, recurrenceId, start, end, kind, seriesId, subject }: ImportedEvent) => ({ uid, recurrenceId, start, end, kind, seriesId, subject });

  test("gives the same meetings, with the same keys, as calendarView: occurrences in the window, at 09:00 London across the clock change", () => {
    const fromList = readGraphCalendar(list(), "PRINCIPAL-A", NAME, "Europe/London");
    const fromView = readGraphCalendar(view, "PRINCIPAL-A", NAME, "Europe/London");
    if (!fromList.ok || !fromView.ok) throw new Error("not read");
    const events = parseAutomate(fromList.payload, MASK).events.map(keyed);
    expect(events).toEqual(parseAutomate(fromView.payload, MASK).events.map(keyed));
    expect(events.map((e) => e.subject)).not.toContain("old");
    expect(events.filter((e) => e.kind === "occurrence")).toHaveLength(10);
  });

  test("sent in pages, it updates what is there, marks nothing gone, and says what to change", () => {
    const paged = readGraphCalendar(list({ "@odata.nextLink": "https://graph.microsoft.com/next" }), "PRINCIPAL-A", NAME, "Europe/London");
    if (!paged.ok) throw new Error(paged.reason);
    expect(paged.payload.keep).toBe("all");
    expect(paged.payload.events.length).toBeGreaterThan(0);
    expect(paged.note).toMatch(/events list in pages.*nothing was marked gone.*pieces A to E/);
  });

  test("a series it can't read is left as it was; when it is all there is, the file is refused with what to change", () => {
    const some = readGraphCalendar(list({ value: [{ ...master, recurrence: undefined }, single("budget", "2026-11-04T10:00:00.0000000", "2026-11-04T11:00:00.0000000")] }), "PRINCIPAL-A", NAME, "Europe/London");
    if (!some.ok) throw new Error(some.reason);
    expect(some.payload.events.map((e) => e.subject)).toEqual(["budget"]);
    expect(some.payload.keep).toEqual([SERIES]);
    expect(some.note).toMatch(/^1 recurring series was left as it was: .*Add recurrence to the \$select/);
    const bare = readGraphCalendar({ ...list(), value: [{ ...master, recurrence: undefined }] }, "PRINCIPAL-A", NAME, "Europe/London");
    expect(bare.ok || bare.reason).toMatch(/Add recurrence to the \$select/);
  });
});
