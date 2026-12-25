import { meetings, type HermesHub } from "@novogent/hermes";
import { z } from "zod";

// One call a person sent a Bot to, run on the home of that Bot. The company server decided who may,
// wrote the notice and keeps the notes before it sends any of these.

const id = z.string().regex(/^[A-Za-z0-9_-]{8,64}$/);

export const meetingAction = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("ready") }),
  z.strictObject({ op: z.literal("setUp") }),
  z.strictObject({ op: z.literal("upcoming"), alias: z.string().min(1).max(64).nullable() }),
  z.strictObject({
    op: z.literal("join"),
    meeting: id,
    link: z.string().max(100),
    guest: z.string().min(1).max(100),
    notice: z.string().min(1).max(400),
    language: z.string().min(1).max(60).nullable(),
  }),
  z.strictObject({ op: z.literal("state"), meeting: id }),
  z.strictObject({ op: z.literal("leave"), meeting: id }),
  z.strictObject({ op: z.literal("words"), meeting: id, after: z.number().int().nonnegative() }),
  z.strictObject({ op: z.literal("forget"), meeting: id }),
  z.strictObject({ op: z.literal("sweep") }),
  z.strictObject({
    op: z.literal("write"),
    job: id,
    language: z.string().min(1).max(60),
    words: z.array(z.strictObject({ who: z.string().max(200), said: z.string() })).min(1),
  }),
  z.strictObject({ op: z.literal("written"), job: id }),
  z.strictObject({ op: z.literal("drop"), job: id }),
]);
export type MeetingAction = z.infer<typeof meetingAction>;

export const meetingResult = z.discriminatedUnion("op", [
  z.strictObject({
    op: z.literal("ready"),
    ready: meetings.meetingReadySchema,
    setup: meetings.meetingSetupSchema,
  }),
  z.strictObject({ op: z.literal("setUp") }),
  z.strictObject({ op: z.literal("upcoming"), value: meetings.upcomingSchema }),
  z.strictObject({ op: z.literal("join") }),
  z.strictObject({ op: z.literal("state"), value: meetings.meetingStateSchema }),
  z.strictObject({ op: z.literal("leave"), value: meetings.meetingStateSchema }),
  z.strictObject({ op: z.literal("words"), value: meetings.meetingWordsSchema }),
  z.strictObject({ op: z.literal("forget") }),
  z.strictObject({ op: z.literal("sweep") }),
  z.strictObject({ op: z.literal("write"), started: z.boolean() }),
  z.strictObject({ op: z.literal("written"), value: meetings.writtenSchema }),
  z.strictObject({ op: z.literal("drop") }),
]);
export type MeetingResult = z.infer<typeof meetingResult>;

/** Homes and Bots that could take notes when last asked; each question starts a program. */
const known = new WeakMap<object, number>();
const KNOWN_MS = 10 * 60_000;

async function readyNow(hub: HermesHub, profile: string): Promise<MeetingResult> {
  const bot = hub.bot(profile);
  const setup = meetings.setupState(bot);
  // A set-up changes what the check reads, so nothing is asked while one runs.
  if (setup === "running") return { op: "ready", ready: "missing", setup };
  if (Date.now() - (known.get(bot) ?? 0) < KNOWN_MS) return { op: "ready", ready: "ready", setup };
  const ready = await meetings.ready(hub, profile);
  if (ready === "ready") known.set(bot, Date.now());
  return { op: "ready", ready, setup: ready === "ready" ? "idle" : setup };
}

export async function executeMeeting(
  hub: HermesHub,
  profile: string,
  action: MeetingAction,
): Promise<MeetingResult> {
  const { api } = hub;
  const { op } = action;
  switch (op) {
    case "ready":
      return readyNow(hub, profile);
    case "setUp":
      meetings.startSetup(hub, profile);
      return { op };
    case "upcoming":
      return { op, value: await meetings.upcoming(api, profile, action.alias) };
    case "join": {
      const { link, guest, notice, language } = action;
      // Asked anew before the next call, in case this one finds a part missing.
      known.delete(hub.bot(profile));
      await meetings.join(hub, profile, action.meeting, { link, guest, notice, language });
      return { op };
    }
    case "state":
      return { op, value: await meetings.state(api, profile, action.meeting) };
    case "leave":
      return { op, value: await meetings.leave(api, profile, action.meeting) };
    case "words":
      return { op, value: await meetings.words(api, profile, action.meeting, action.after) };
    case "forget":
      await meetings.forget(api, profile, action.meeting);
      return { op };
    case "sweep":
      await meetings.sweep(api, profile);
      return { op };
    case "write": {
      const { job, language, words } = action;
      return {
        op,
        started: (await meetings.write(api, profile, { job, language, words })).started,
      };
    }
    case "written":
      return { op, value: await meetings.written(api, profile, action.job) };
    case "drop":
      await meetings.drop(api, profile, action.job);
      return { op };
  }
}
