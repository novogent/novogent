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
import { EVERY_DAY, normalizeDays, routineClock, zoneCity, zoneLabel } from "./words.ts";

// The new-routine and edit forms as data, shared by every client: what the person has picked so
// far, whether it can be saved, and the API input it becomes.

/** How often: at a time on chosen days, every few hours, once, or (editing) as it already is. */
export type WhenKind = "time" | "every" | "once" | "keep";

export interface RoutineDraft {
  /** The person's own instruction (a new routine of their own, or editing one). */
  instruction: string;
  /** Values of a ready-made routine's own fields, by field name. */
  values: Record<string, string>;
  kind: WhenKind;
  hour: number;
  minute: number;
  days: Weekday[];
  /** For `every`: hours between runs. */
  everyHours: number;
  /** For `once`: the day, `YYYY-MM-DD` on the draft's clock. */
  onceDate: string;
  /** The time zone the time is on; null for a routine that keeps its Bot's own. */
  zone: string | null;
  /** Messaging platforms that receive the result besides the Bot's chat. */
  channels: string[];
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

/** The hours a person can pick for "every few hours". */
export const EVERY_HOURS = [1, 2, 3, 6, 12] as const;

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

/**
 * Whose clock the draft's time is on, null when it is the reader's. A city's also gives the
 * instant the time next stands for, to show on the reader's clock. `routine` is the one edited.
 */
export function draftClock(
  draft: RoutineDraft,
  now: number,
  routine?: Routine,
): { city: string; at: number } | "bot" | null {
  if (draft.kind !== "time" && draft.kind !== "once") return null;
  if (draft.zone === null) return routine && !routineClock(routine, now) ? null : "bot";
  const city = zoneLabel(draft.zone, now);
  return city ? { city, at: draftInstant(draft, now) } : null;
}

/** The instant the draft's time stands for: on its day, or today for one that repeats. */
export function draftInstant(draft: RoutineDraft, now: number): number {
  const zone = draftZone(draft);
  const day = draft.kind === "once" ? draft.onceDate : dayKey(now, zone);
  return onceInstant(day, draft.hour, draft.minute, zone);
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
  if (draft.kind !== "time" && draft.kind !== "once") return [];
  const clocks: DraftClock[] = [];
  if (routine && draft.kind === "time") {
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
  return {
    instruction: "",
    values: {},
    kind: "time",
    hour: wallClock(next, zone).h,
    minute: 0,
    days: [...EVERY_DAY],
    everyHours: 3,
    // The day of that next hour, so a draft opened after 23:00 starts tomorrow, not in the past.
    onceDate: dayKey(next, zone),
    zone,
    channels: [],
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
    instruction: routine.instruction,
    channels: [...routine.delivery.channels],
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
    case "every":
      return schedule.minutes % 60 === 0
        ? { ...draft, kind: "every", everyHours: schedule.minutes / 60 }
        : { ...draft, kind: "keep" };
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

/** The schedule a draft picks; null when it keeps the one the routine has. */
export function draftWhen(draft: RoutineDraft): When | null {
  switch (draft.kind) {
    case "time":
      return {
        kind: "time",
        hour: draft.hour,
        minute: draft.minute,
        days: normalizeDays(draft.days),
      };
    case "every":
      return { kind: "every", minutes: draft.everyHours * 60 };
    case "once":
      return { kind: "once", at: draftOnce(draft) };
    case "keep":
      return null;
  }
}

/** What stops a draft from being saved, first problem first; null when it can be saved. */
export type DraftProblem = "instruction" | "field" | "days" | "past";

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
  if (draft.kind === "time" && draft.days.length === 0) return "days";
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
  if (!when) return null;
  return {
    botId: routine.botId,
    name: routine.name.trim().slice(0, 80),
    when,
    timezone: draftZone(draft),
    channels: draft.channels,
    result: draft.result,
    notify: draft.notify,
    from: routine.preset
      ? {
          kind: "preset",
          key: routine.preset,
          values: Object.fromEntries(Object.entries(draft.values).map(([k, v]) => [k, v.trim()])),
        }
      : { kind: "own", instruction: draft.instruction.trim() },
  };
}

function sameWhen(when: When, schedule: Routine["schedule"]): boolean {
  if (when.kind !== schedule.kind) return false;
  if (when.kind === "time" && schedule.kind === "time") {
    const days = normalizeDays(schedule.days);
    return (
      when.hour === schedule.hour &&
      when.minute === schedule.minute &&
      when.days.length === days.length &&
      when.days.every((d, i) => d === days[i])
    );
  }
  if (when.kind === "every" && schedule.kind === "every") return when.minutes === schedule.minutes;
  if (when.kind === "once" && schedule.kind === "once") {
    // The form keeps minutes only; Hermes may hold seconds.
    return Math.floor(when.at / 60_000) === Math.floor(schedule.at / 60_000);
  }
  return false;
}

/** The update input for an edited routine: only what changed. */
export function updateInput(
  draft: RoutineDraft,
  routine: Routine,
  name: string,
): UpdateRoutineInput {
  const when = draftWhen(draft);
  // A time keeps the clock it was on until the person moves it to their own.
  const moved = draft.kind === "time" && draft.zone !== routine.timezone;
  const sameChannels =
    draft.channels.length === routine.delivery.channels.length &&
    draft.channels.every((c) => routine.delivery.channels.includes(c));
  const trimmedName = name.trim().slice(0, 80);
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
    ...(draft.result === routine.result ? {} : { result: draft.result }),
    ...(routine.check && !parseCheck(draft.check) ? { check: null } : {}),
  };
}

/** The check to set besides a draft's other changes: one that is new, other, or whose file changed. */
export function checkInput(
  draft: RoutineDraft,
  routine: Pick<Routine, "id" | "botId" | "check">,
): SetRoutineCheckInput | null {
  const check = parseCheck(draft.check);
  if (!check) return null;
  if (draft.check.trim() === checkLine(routine.check) && !routine.check?.changed) return null;
  return { botId: routine.botId, routineId: routine.id, check };
}
