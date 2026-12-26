import { addDays, dateFormat, dayKey, dayStart, wallClock } from "../reader-clock.ts";

/**
 * An appointment or a deadline a Bot's reply offers for the person's own calendar, written as
 * `::event{title="Dentist" start="2026-12-31T15:00+03:00"}`. Novogent only fills the form or the
 * file in: the person saves it, and nothing of their calendar is read.
 */
export interface CalendarEvent {
  title: string;
  when: EventTime;
  place: string | null;
  note: string | null;
  /** Minutes before the start at which the calendar should remind the person. */
  remind: number | null;
}

/** Two instants, or whole days wherever the person is; `last` is the last day it takes. */
export type EventTime =
  | { allDay: false; start: number; end: number }
  | { allDay: true; first: string; last: string };

const MINUTE = 60_000;
const DAY_MINUTES = 24 * 60;
/** What a calendar app gives an appointment without an end. */
const HOUR = 60 * MINUTE;
const REMIND_MAX = 28 * DAY_MINUTES;
const TITLE_MAX = 120;
const TEXT_MAX = 500;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MOMENT = /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?(?:Z|[+-]\d{2}:\d{2})$/;

/** A day the calendar has: `Date` would read February 30 as a day in March. */
const isDay = (text: string) => DAY.test(text) && addDays(text, 0) === text;

function instant(text: string): number | null {
  const day = MOMENT.exec(text)?.[1];
  const at = day && isDay(day) ? Date.parse(text) : Number.NaN;
  return Number.isNaN(at) ? null : at;
}

function readTime(start: string, end: string | null): EventTime | string {
  if (isDay(start)) {
    const last = end ?? start;
    if (!isDay(last)) return `end="${last}" is a day, as start is`;
    return last < start
      ? `end="${last}" is before the start`
      : { allDay: true, first: start, last };
  }
  const from = instant(start);
  if (from === null)
    return `start="${start}" is a day such as 2026-12-31, or a time with its offset such as 2026-12-31T15:00+03:00`;
  const to = end === null ? from + HOUR : instant(end);
  if (to === null) return `end="${end}" is a time with its offset, as start is`;
  return to < from ? `end="${end}" is before the start` : { allDay: false, start: from, end: to };
}

const clip = (text: string | null, max: number) =>
  text && text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;

/** The event a line's fields name, or what is wrong with them. */
export function readEvent(
  title: string | null,
  get: (key: string) => string | null,
): CalendarEvent | string {
  if (!title) return `needs title="…", what the calendar calls it`;
  const start = get("start");
  if (!start) return `needs start="…", a day or a time with its offset`;
  const when = readTime(start, get("end"));
  if (typeof when === "string") return when;
  const remindText = get("remind");
  const remind = remindText === null ? null : Number(remindText);
  if (remind !== null && !(Number.isInteger(remind) && remind >= 0 && remind <= REMIND_MAX))
    return `remind="${remindText}" is whole minutes before the start, at most ${REMIND_MAX}`;
  return {
    title: clip(title, TITLE_MAX) ?? title,
    when,
    place: clip(get("place"), TITLE_MAX),
    note: clip(get("note"), TEXT_MAX),
    remind,
  };
}

const HOURS = { hour: "numeric", minute: "2-digit" } as const;

/** When it is, on the reader's clock; the year only where it is not this one. */
export function eventWhen({ when }: CalendarEvent, locale: string, now: number): string {
  const first = when.allDay ? when.first : dayKey(when.start);
  const day: Intl.DateTimeFormatOptions = {
    weekday: "short",
    day: "numeric",
    month: "long",
    ...(first.slice(0, 4) === dayKey(now).slice(0, 4) ? {} : { year: "numeric" }),
  };
  if (!when.allDay)
    return dateFormat(locale, { ...day, ...HOURS }).formatRange(when.start, when.end);
  // A whole day is the same day in every zone.
  const format = dateFormat(locale, { ...day, timeZone: "UTC" });
  return format.formatRange(Date.parse(when.first), Date.parse(when.last));
}

/** When the calendar reminds the person: a time, with its day where that is not the event's first. */
export function eventReminder({ when, remind }: CalendarEvent, locale: string): string | null {
  if (remind === null) return null;
  const start = when.allDay ? dayStart(when.first) : when.start;
  const at = start - remind * MINUTE;
  const near = dayKey(at) === dayKey(start);
  return dateFormat(locale, {
    ...(near ? {} : { weekday: "short", day: "numeric", month: "long" }),
    ...HOURS,
  }).format(at);
}

/** The event as words in no language, for a reply read or copied as plain text. */
export function eventText({ title, when, place }: CalendarEvent): string {
  const two = (part: number) => String(part).padStart(2, "0");
  const clock = (at: number) => {
    const { h, mi } = wallClock(at);
    return `${dayKey(at)} ${two(h)}:${two(mi)}`;
  };
  const [from, to] = when.allDay ? [when.first, when.last] : [clock(when.start), clock(when.end)];
  return [`${title}: ${from === to ? from : `${from} – ${to}`}`, place].filter(Boolean).join("\n");
}

/** The UTF-8 bytes of one character, which a calendar file counts its lines in. */
function bytes(char: string): number {
  const code = char.codePointAt(0) ?? 0;
  return code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
}

/** A line of at most 75 bytes, going on after a line break and a space (RFC 5545, 3.1). */
function fold(line: string): string {
  let out = "";
  let room = 75;
  for (const char of line) {
    const size = bytes(char);
    if (size > room) {
      out += "\r\n ";
      room = 74;
    }
    out += char;
    room -= size;
  }
  return out;
}

const escaped = (text: string) =>
  text.replace(/[\\;,]/g, (char) => `\\${char}`).replace(/\r?\n/g, "\\n");

/** `20261231T120000Z` */
const utc = (at: number) => new Date(at).toISOString().replace(/\.\d+/, "").replace(/[-:]/g, "");
const compact = (day: string) => day.replaceAll("-", "");

/**
 * The event as a calendar file (iCalendar, RFC 5545), which every calendar app opens. The same event
 * keeps its `UID`, so that opening the file twice does not add it twice.
 */
export function calendarFile({ title, when, place, note, remind }: CalendarEvent, now: number) {
  const start = when.allDay ? compact(when.first) : utc(when.start);
  let hash = 0;
  for (const char of title) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Novogent//Novogent//EN",
    "BEGIN:VEVENT",
    `UID:${start}-${hash.toString(36)}@novogent`,
    `DTSTAMP:${utc(now)}`,
    ...(when.allDay
      ? [`DTSTART;VALUE=DATE:${start}`, `DTEND;VALUE=DATE:${compact(addDays(when.last, 1))}`]
      : [`DTSTART:${start}`, `DTEND:${utc(when.end)}`]),
    `SUMMARY:${escaped(title)}`,
    ...(place ? [`LOCATION:${escaped(place)}`] : []),
    ...(note ? [`DESCRIPTION:${escaped(note)}`] : []),
    ...(remind === null
      ? []
      : [
          "BEGIN:VALARM",
          "ACTION:DISPLAY",
          `DESCRIPTION:${escaped(title)}`,
          `TRIGGER:-PT${remind}M`,
          "END:VALARM",
        ]),
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return `${lines.map(fold).join("\r\n")}\r\n`;
}
