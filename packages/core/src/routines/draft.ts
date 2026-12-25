import { cronFields, monthLength } from "@novogent/api/schemas/cron-line";
import type {
  CreateRoutineInput,
  Preset,
  Routine,
  RoutineNotify,
  RoutineResult,
  SetRoutineCheckInput,
  UpdateRoutineInput,
  Weekday,
  When,
} from "@novogent/api/schemas/routines";

import { dayKey, isZone, readerZone, wallClock, zonedInstant } from "../reader-clock.ts";
import {
  blankStart,
  startDraft,
  startFields,
  startKey,
  type StartChoice,
  type StartDraft,
} from "./starts.ts";
import { EVERY_DAY, normalizeDays, routineClock, zoneCity, zoneLabel } from "./words.ts";

// The new-routine and edit forms as data, shared by every client: what the person has picked so
// far, whether it can be saved, and the API input it becomes.

/** How often: one of the picked forms, or (editing) as it already is. */
export type WhenKind = When["kind"] | "keep";

/** The rhythms a person's own routine can have, in the order the form lists them. */
export const WHEN_KINDS = [
  "time",
  "times",
  "every",
  "month",
  "year",
  "once",
  "cron",
] as const satisfies readonly When["kind"][];

/** The rhythms whose time is read on a clock again and again. */
const repeatsOnClock = (kind: WhenKind) =>
  kind === "time" || kind === "times" || kind === "month" || kind === "year" || kind === "cron";

export interface RoutineDraft {
  /** What starts it besides its time, whose rhythm is then how often it looks; null for its time alone. */
  starts: StartDraft | null;
  /** The person's own instruction (a new routine of their own, or editing one). */
  instruction: string;
  /** Values of a ready-made routine's own fields, by field name. */
  values: Record<string, string>;
  kind: WhenKind;
  hour: number;
  minute: number;
  days: Weekday[];
  /** For `times`: the hours it runs at, each at `minute`. */
  hours: number[];
  /** For `month` and `year`: the day; `last`, the month's last, only for `month`. */
  monthDay: number | "last";
  /** For `year`: the month, 1 to 12. */
  month: number;
  /** For `every`: the time between runs, 0 while the field is empty. */
  every: { count: number; unit: "minutes" | "hours" };
  /** For `cron`: the line as typed. */
  line: string;
  /** For `once`: the day, `YYYY-MM-DD` on the draft's clock. */
  onceDate: string;
  /** The time zone the time is on; null for a routine that keeps its Bot's own. */
  zone: string | null;
  /** Messaging platforms that receive the result besides the Bot's chat. */
  channels: string[];
  /** The group whose people get the result too; null for none. */
  groupId: string | null;
  /** A file of the working folder to run first, with its arguments, as one line; empty for none. */
  check: string;
  /** How its results reach people: a card in the chat, the Bot's review, or the list alone. */
  result: RoutineResult;
  /** When the person setting it up hears about a run; a new routine only. */
  notify: RoutineNotify;
}

/** The file and arguments a check line names; quotes keep an argument with spaces together. */
export function parseCheck(line: string): { file: string; args: string[] } | null {
  const words = [...line.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map(
    (match) => match[1] ?? match[2] ?? match[3] ?? "",
  );
  const [file, ...args] = words.filter(Boolean);
  return file ? { file, args } : null;
}

/** A routine's check as the one line its form edits. */
export function checkLine(check: Routine["check"]): string {
  if (!check) return "";
  return [check.file, ...check.args]
    .map((word) => (/\s/.test(word) ? `"${word}"` : word))
    .join(" ");
}

/** The longest interval in each unit: a week. */
const LONGEST_EVERY = { minutes: 7 * 24 * 60, hours: 7 * 24 } as const;

/** The instant a day and time on `zone`'s clock (the reader's by default) stand for; NaN for a bad day. */
export function onceInstant(date: string, hour: number, minute: number, zone?: string): number {
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!day) return Number.NaN;
  return zonedInstant(Number(day[1]), Number(day[2]), Number(day[3]), hour, minute, zone);
}

/** The zone a draft's date and time are read in; the reader's for one on its Bot's own clock. */
export const draftZone = ({ zone }: Pick<RoutineDraft, "zone">): string =>
  isZone(zone) ? zone : readerZone();

const draftOnce = (draft: RoutineDraft) =>
  onceInstant(draft.onceDate, draft.hour, draft.minute, draftZone(draft));

/** The draft with another rhythm. A one-off is an instant, so it needs a zone of its own. */
export const withKind = (draft: RoutineDraft, kind: WhenKind): RoutineDraft => ({
  ...draft,
  kind,
  zone: kind === "once" ? draftZone(draft) : draft.zone,
});

/** The draft that starts when something happens, or by its time again; a start looks every 10 minutes. */
export function withStart(draft: RoutineDraft, kind: StartChoice | null): RoutineDraft {
  const looked = draft.starts !== null && draft.starts.kind !== "call";
  const looks = kind !== null && kind !== "call";
  // A look every few minutes is free, a run is not, so its rhythm does not outlive the look.
  const left = looked && !looks && (draft.kind === "every" || draft.kind === "keep");
  return {
    ...draft,
    starts: kind && blankStart(kind),
    ...(looks && !looked ? { kind: "every", every: { count: 10, unit: "minutes" } } : {}),
    ...(left ? { kind: "time" } : {}),
  };
}

/** Whether something at an app decides about a run, so a check has no place in the form. */
export const looksAtApp = ({ starts }: Pick<RoutineDraft, "starts">): boolean =>
  starts !== null && starts.kind !== "page" && starts.kind !== "call";

/**
 * Whose clock the draft's time is on, null when it is the reader's. A city's also gives the
 * instant the time next stands for, to show on the reader's clock. `routine` is the one edited.
 */
export function draftClock(
  draft: RoutineDraft,
  now: number,
  routine?: Routine,
): { city: string; at: number } | "bot" | null {
  if (!repeatsOnClock(draft.kind) && draft.kind !== "once") return null;
  if (draft.zone === null) return routine && !routineClock(routine, now) ? null : "bot";
  const city = zoneLabel(draft.zone, now);
  return city ? { city, at: draftInstant(draft, now) } : null;
}

/** The instant the draft's time stands for: on its day, or today for one that repeats. */
export function draftInstant(draft: RoutineDraft, now: number): number {
  const zone = draftZone(draft);
  const day = draft.kind === "once" ? draft.onceDate : dayKey(now, zone);
  const hour = draft.kind === "times" ? (draft.hours[0] ?? draft.hour) : draft.hour;
  return onceInstant(day, hour, draft.minute, zone);
}

/** A clock the draft's time can be on; null is the Bot's own, which the form only keeps. */
export interface DraftClock {
  whose: "routine" | "bot" | "company" | "mine";
  zone: string | null;
  city: string;
}

/**
 * The clocks to choose from for the draft's time: the one the edited `routine` has, the company's
 * and the reader's, each only where it differs from the reader's. Empty when none does.
 */
export function draftClocks(
  draft: RoutineDraft,
  company: string,
  now: number,
  routine?: Routine,
): DraftClock[] {
  const repeats = repeatsOnClock(draft.kind);
  if (!repeats && draft.kind !== "once") return [];
  const clocks: DraftClock[] = [];
  if (routine && repeats) {
    const zone = routine.timezone;
    if (zone === null) {
      if (routineClock(routine, now) === "bot") clocks.push({ whose: "bot", zone, city: "" });
    } else if (zone !== company && zoneLabel(zone, now))
      clocks.push({ whose: "routine", zone, city: zoneCity(zone) });
  }
  if (zoneLabel(company, now))
    clocks.push({ whose: "company", zone: company, city: zoneCity(company) });
  if (clocks.length === 0) return [];
  const mine = readerZone();
  return [...clocks, { whose: "mine", zone: mine, city: zoneCity(mine) }];
}

const blank = (now: number, zone: string = readerZone()): RoutineDraft => {
  const next = now + 60 * 60_000;
  const today = wallClock(now, zone);
  return {
    starts: null,
    instruction: "",
    values: {},
    kind: "time",
    hour: wallClock(next, zone).h,
    minute: 0,
    days: [...EVERY_DAY],
    hours: [9, 13, 17],
    monthDay: 1,
    month: today.mo,
    every: { count: 3, unit: "hours" },
    line: "",
    // The day of that next hour, so a draft opened after 23:00 starts tomorrow, not in the past.
    onceDate: dayKey(next, zone),
    zone,
    channels: [],
    groupId: null,
    check: "",
    result: "card",
    notify: "needs",
  };
};

/** A routine in the person's own words on the company's clock, from its next full hour, every day. */
export const ownDraft = (now: number, company: string): RoutineDraft => blank(now, company);

/**
 * A ready-made routine with Hermes's defaults on the company's clock; `defaults` replaces a
 * field's default text.
 */
export function presetDraft(
  preset: Preset,
  now: number,
  company: string,
  defaults: Record<string, string> = {},
): RoutineDraft {
  const values: Record<string, string> = {};
  for (const field of preset.fields) values[field.name] = defaults[field.name] ?? field.default;
  return {
    ...blank(now, company),
    values,
    hour: preset.time?.hour ?? 8,
    minute: preset.time?.minute ?? 0,
    days:
      preset.days === "one"
        ? normalizeDays(preset.defaultDays).slice(0, 1)
        : normalizeDays(preset.defaultDays),
  };
}

/** A routine as it stands, to change. A schedule the form cannot say is kept unless replaced. */
export function editDraft(routine: Routine, now: number): RoutineDraft {
  const draft: RoutineDraft = {
    ...blank(now),
    starts: startDraft(routine),
    instruction: routine.instruction,
    channels: [...routine.delivery.channels],
    groupId: routine.group?.id ?? null,
    check: checkLine(routine.check),
    result: routine.result,
  };
  const schedule = routine.schedule;
  switch (schedule.kind) {
    case "time":
      return {
        ...draft,
        hour: schedule.hour,
        minute: schedule.minute,
        days: normalizeDays(schedule.days),
        zone: routine.timezone,
      };
    case "times":
      return {
        ...draft,
        kind: "times",
        hours: [...schedule.hours],
        minute: schedule.minute,
        days: normalizeDays(schedule.days),
        zone: routine.timezone,
      };
    case "month":
    case "year":
      return {
        ...draft,
        kind: schedule.kind,
        ...(schedule.kind === "year" ? { month: schedule.month } : {}),
        monthDay: schedule.day,
        hour: schedule.hour,
        minute: schedule.minute,
        zone: routine.timezone,
      };
    case "cron":
      return { ...draft, kind: "cron", line: schedule.line, zone: routine.timezone };
    case "every":
      return {
        ...draft,
        kind: "every",
        every:
          schedule.minutes % 60 === 0
            ? { count: schedule.minutes / 60, unit: "hours" }
            : { count: schedule.minutes, unit: "minutes" },
      };
    case "once": {
      const at = wallClock(schedule.at);
      return {
        ...draft,
        kind: "once",
        onceDate: dayKey(schedule.at),
        hour: at.h,
        minute: at.mi,
      };
    }
    case "other":
      return { ...draft, kind: "keep" };
  }
}

/** The schedule a draft picks; null when it keeps the routine's own or does not say one yet. */
export function draftWhen(draft: RoutineDraft): When | null {
  switch (draft.kind) {
    case "time":
      return {
        kind: "time",
        hour: draft.hour,
        minute: draft.minute,
        days: normalizeDays(draft.days),
      };
    case "times": {
      const hours = [...new Set(draft.hours)].sort((a, b) => a - b);
      const [only] = hours;
      if (only === undefined) return null;
      const { minute } = draft;
      const days = normalizeDays(draft.days);
      return hours.length > 1
        ? { kind: "times", hours, minute, days }
        : { kind: "time", hour: only, minute, days };
    }
    case "month":
      return { kind: "month", day: draft.monthDay, hour: draft.hour, minute: draft.minute };
    case "year": {
      // A month picked after its day may be shorter than it.
      const longest = monthLength(draft.month);
      const day = draft.monthDay === "last" ? longest : Math.min(draft.monthDay, longest);
      return { kind: "year", month: draft.month, day, hour: draft.hour, minute: draft.minute };
    }
    case "cron":
      return cronFields(draft.line) ? { kind: "cron", line: draft.line.trim() } : null;
    case "every": {
      const { count, unit } = draft.every;
      const fits = Number.isInteger(count) && count >= 1 && count <= LONGEST_EVERY[unit];
      return fits ? { kind: "every", minutes: unit === "hours" ? count * 60 : count } : null;
    }
    case "once":
      return { kind: "once", at: draftOnce(draft) };
    case "keep":
      return null;
  }
}

/** What stops a draft from being saved, first problem first; null when it can be saved. */
export type DraftProblem =
  | "instruction"
  | "field"
  | "start"
  | "days"
  | "hours"
  | "every"
  | "line"
  | "past";

/** A one-off must be at least this far ahead, so it does not land in the past before it is saved. */
const ONCE_LEAD_MS = 60_000;

export function draftProblem(
  draft: RoutineDraft,
  options: { now: number; preset?: Preset; needsInstruction: boolean },
): DraftProblem | null {
  if (options.needsInstruction && !draft.instruction.trim()) return "instruction";
  if (options.preset?.fields.some((f) => !f.optional && !(draft.values[f.name] ?? "").trim())) {
    return "field";
  }
  if (draft.starts && !startFields(draft.starts)) return "start";
  if (draft.kind !== "keep" && !draftWhen(draft))
    return draft.kind === "times" ? "hours" : draft.kind === "cron" ? "line" : "every";
  if ((draft.kind === "time" || draft.kind === "times") && draft.days.length === 0) return "days";
  if (draft.kind === "once") {
    const at = draftOnce(draft);
    if (Number.isNaN(at) || at < options.now + ONCE_LEAD_MS) return "past";
  }
  return null;
}

/** A short name from the person's own words: their first sentence, at most 60 characters. */
export function nameFromInstruction(text: string): string {
  const first = (text.trim().split(/\n|(?<=[.!?])\s/)[0] ?? "").replace(/[.!?\s]+$/, "").trim();
  const short = first.length > 60 ? `${first.slice(0, 59).trimEnd()}…` : first;
  return short ? short.charAt(0).toLocaleUpperCase() + short.slice(1) : "";
}

/** The create input for a draft; null while it keeps a schedule a new routine does not have. */
export function createInput(
  draft: RoutineDraft,
  routine: { botId: string; name: string; preset?: string },
): CreateRoutineInput | null {
  const when = draftWhen(draft);
  const starts = draft.starts && startFields(draft.starts);
  if (!when || (draft.starts && !starts)) return null;
  return {
    botId: routine.botId,
    name: routine.name.trim().slice(0, 80),
    when,
    timezone: draftZone(draft),
    channels: draft.channels,
    ...(draft.groupId ? { groupId: draft.groupId } : {}),
    result: draft.result,
    notify: draft.notify,
    // A check already compares what is there now with what was there before.
    ...(parseCheck(draft.check) && !looksAtApp(draft) ? { remembers: false } : {}),
    ...(starts?.startsWhen ? { startsWhen: starts.startsWhen } : {}),
    ...(starts?.watch ? { watch: starts.watch } : {}),
    from: routine.preset
      ? {
          kind: "preset",
          key: routine.preset,
          values: Object.fromEntries(Object.entries(draft.values).map(([k, v]) => [k, v.trim()])),
        }
      : { kind: "own", instruction: draft.instruction.trim() },
  };
}

/** A schedule as one line, equal for two that say the same. */
function whenKey(when: Routine["schedule"]): string {
  switch (when.kind) {
    case "time":
      return `time ${when.hour}:${when.minute} ${normalizeDays(when.days).join()}`;
    case "times": {
      const hours = [...new Set(when.hours)].sort((a, b) => a - b);
      return `times ${hours.join()}:${when.minute} ${normalizeDays(when.days).join()}`;
    }
    case "month":
      return `month ${when.day} ${when.hour}:${when.minute}`;
    case "year":
      return `year ${when.month}-${when.day} ${when.hour}:${when.minute}`;
    case "cron":
      return `cron ${when.line.trim().split(/\s+/).join(" ")}`;
    case "every":
      return `every ${when.minutes}`;
    case "once":
      // The form keeps minutes only; Hermes may hold seconds.
      return `once ${Math.floor(when.at / 60_000)}`;
    case "other":
      return `other ${when.text}`;
  }
}

const sameWhen = (when: When, schedule: Routine["schedule"]) => whenKey(when) === whenKey(schedule);

/** The update input for an edited routine: only what changed. */
export function updateInput(
  draft: RoutineDraft,
  routine: Routine,
  name: string,
): UpdateRoutineInput {
  const when = draftWhen(draft);
  // A time keeps the clock it was on until the person moves it to their own.
  const moved = repeatsOnClock(draft.kind) && draft.zone !== routine.timezone;
  const sameChannels =
    draft.channels.length === routine.delivery.channels.length &&
    draft.channels.every((c) => routine.delivery.channels.includes(c));
  const trimmedName = name.trim().slice(0, 80);
  const { startsWhen, watch } = (draft.starts &&
    startFields(draft.starts, routine.startsWhen?.perHour)) ?? { startsWhen: null, watch: null };
  return {
    botId: routine.botId,
    routineId: routine.id,
    ...(trimmedName && trimmedName !== routine.name ? { name: trimmedName } : {}),
    ...(draft.instruction.trim() && draft.instruction.trim() !== routine.instruction
      ? { instruction: draft.instruction.trim() }
      : {}),
    ...(when && (moved || !sameWhen(when, routine.schedule))
      ? { when, ...(draft.zone ? { timezone: draft.zone } : {}) }
      : {}),
    ...(sameChannels ? {} : { channels: draft.channels }),
    ...(draft.groupId === (routine.group?.id ?? null) ? {} : { groupId: draft.groupId }),
    ...(draft.result === routine.result ? {} : { result: draft.result }),
    ...(startKey(startsWhen) === startKey(routine.startsWhen) ? {} : { startsWhen }),
    ...(watch === routine.watch ? {} : { watch }),
    ...(routine.check && (looksAtApp(draft) || !parseCheck(draft.check)) ? { check: null } : {}),
  };
}

/** The check to set besides a draft's other changes: one that is new, other, or whose file changed. */
export function checkInput(
  draft: RoutineDraft,
  routine: Pick<Routine, "id" | "botId" | "check">,
): SetRoutineCheckInput | null {
  const check = parseCheck(draft.check);
  if (!check || looksAtApp(draft)) return null;
  if (draft.check.trim() === checkLine(routine.check) && !routine.check?.changed) return null;
  return { botId: routine.botId, routineId: routine.id, check };
}
