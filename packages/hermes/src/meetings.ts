import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";

import { z } from "zod";

import type { HermesApi } from "./api";
import type { BotConnection } from "./connection";
import type { HermesHub } from "./hub";
import { hermesProcessEnv } from "./install";
import { modelCallUsageSchema } from "./memory-model";
import { PLUGIN } from "./plugin-links";
import { switchPlugin } from "./plugin-switch";
import { assertProfileName } from "./profile-name";
import { refreshPromptsAfterSave } from "./profiles";

// The notes of one Google Meet call. Hermes's official plugin joins the call and reads Google's
// captions, but tells nobody in it; Novogent's own plugin runs that bot, holds it until the notice
// stands in the call's chat, and answers these routes.

const run = promisify(execFile);

/** Hermes's official plugin, by its name in the catalog. */
const MEET_PLUGIN = "google-meet";
const COMMAND = "novogent-meeting";
const STEP_TIMEOUT_MS = 15 * 60_000;
const CHECK_TIMEOUT_MS = 60_000;
/** The plugin waits up to ten seconds for the Bot to leave before it ends its process. */
const LEAVE_TIMEOUT_MS = 30_000;
const CALENDAR_TIMEOUT_MS = 100_000;

/** `missing`: a set-up brings it. `unfit`: this computer or this version of the plugin cannot. */
export const meetingReadySchema = z.enum(["ready", "missing", "unfit"]);
export type MeetingReady = z.infer<typeof meetingReadySchema>;

/** The answer is the last line; other plugins may print before it. */
const lastLine = (text: string): unknown => JSON.parse(text.trim().split("\n").at(-1) ?? "");

/** Whether a Bot can take notes in a call now. It starts a program, so ask seldom. */
export async function ready(hub: HermesHub, profile: string): Promise<MeetingReady> {
  assertProfileName(profile);
  const { stdout } = await run(hub.install.bin, ["-p", profile, COMMAND, "check"], {
    env: hermesProcessEnv(hub.install),
    timeout: CHECK_TIMEOUT_MS,
  });
  return z.object({ ready: meetingReadySchema }).parse(lastLine(stdout)).ready;
}

export const meetingSetupSchema = z.enum(["idle", "running", "failed"]);
export type MeetingSetup = z.infer<typeof meetingSetupSchema>;
const setups = new WeakMap<BotConnection, MeetingSetup>();

/** Where the last set-up stands; `idle` once it worked, and after a restart. */
export const setupState = (bot: BotConnection): MeetingSetup => setups.get(bot) ?? "idle";

/**
 * Brings the official plugin with its packages, and the browser it uses, into a Bot's profile. Each
 * step may find its part there already, so only the check at the end says whether it worked.
 */
export function startSetup(hub: HermesHub, profile: string): void {
  assertProfileName(profile);
  const bot = hub.bot(profile);
  if (setupState(bot) === "running") return;
  setups.set(bot, "running");
  const hermes = (...args: string[]) =>
    run(hub.install.bin, ["-p", profile, ...args], {
      env: hermesProcessEnv(hub.install),
      timeout: STEP_TIMEOUT_MS,
      maxBuffer: 16 << 20,
    }).then(
      () => undefined,
      () => undefined,
    );
  const work = async (): Promise<MeetingSetup> => {
    await hermes("plugins", "install", MEET_PLUGIN, "--enable", "--yes-deps");
    await switchPlugin(hub, profile, MEET_PLUGIN, true).catch(() => undefined);
    await hermes("meet", "install");
    await refreshPromptsAfterSave(hub, profile);
    return (await ready(hub, profile)) === "ready" ? "idle" : "failed";
  };
  void work()
    .catch((): MeetingSetup => "failed")
    .then((state) => setups.set(bot, state));
}

export interface MeetingWish {
  link: string;
  /** The name the Bot shows in the call. */
  guest: string;
  /** What it writes in the call's chat before it listens. */
  notice: string;
  /** The language spoken, by its English name in Meet; null leaves Meet's own setting. */
  language: string | null;
}

/**
 * Sends a Bot to a call in a process of its own, which outlives the request and ends with the call.
 * The wish goes in on stdin, since a command line can be read by every user of the computer.
 */
export function join(hub: HermesHub, profile: string, meeting: string, wish: MeetingWish) {
  assertProfileName(profile);
  return new Promise<void>((resolve, reject) => {
    const child = spawn(hub.install.bin, ["-p", profile, COMMAND, "run", meeting], {
      env: hermesProcessEnv(hub.install),
      stdio: ["pipe", "ignore", "ignore"],
      detached: true,
    });
    child.once("error", reject);
    child.once("spawn", () => {
      child.unref();
      resolve();
    });
    // A process that ended before it read the wish is seen by its state.
    child.stdin.on("error", () => undefined);
    child.stdin.end(JSON.stringify(wish));
  });
}

/**
 * Why a call ended. `nobody`: not let in within ten minutes; `refused`: Meet or its host turned the
 * Bot away; `notice`: the notice could not be sent, so no word was taken; `over`: everybody left.
 */
export const meetingEndSchema = z.enum([
  "nobody",
  "refused",
  "notice",
  "over",
  "left",
  "removed",
  "long",
  "unfit",
  "failed",
]);
export type MeetingEnd = z.infer<typeof meetingEndSchema>;

/** `off`: the captions did not come on; `language`: they stay in another language. */
export const captionTroubleSchema = z.enum(["off", "language"]);

const running = {
  /** When the notice was seen in the call's chat, in seconds. */
  noticeAt: z.number().nullable(),
  captions: captionTroubleSchema.nullable(),
};
export const meetingStateSchema = z.discriminatedUnion("state", [
  /** This computer knows nothing of it, or its process is still on its way. */
  z.object({ state: z.literal("gone") }),
  z.object({ state: z.literal("starting"), ...running }),
  z.object({ state: z.literal("waiting"), ...running }),
  z.object({ state: z.literal("joined"), ...running }),
  z.object({ state: z.literal("noting"), ...running }),
  z.object({ state: z.literal("ended"), reason: meetingEndSchema, ...running }),
]);
export type MeetingState = z.infer<typeof meetingStateSchema>;

export const meetingWordsSchema = z.object({
  /** `at` in seconds. */
  words: z.array(z.object({ who: z.string(), said: z.string(), at: z.number() })),
  next: z.number().int().nullable(),
});
export type MeetingWords = z.infer<typeof meetingWordsSchema>;

/** `signedOut`: the Bot's model service has no sign-in for calls outside a chat. */
export const notesTroubleSchema = z.enum(["signedOut", "model"]);
const usedSchema = z.array(
  z.object({ service: z.string(), model: z.string(), usage: modelCallUsageSchema }),
);
export const writtenSchema = z.discriminatedUnion("state", [
  z.object({ state: z.literal("writing") }),
  z.object({ state: z.literal("gone") }),
  z.object({ state: z.literal("failed"), reason: notesTroubleSchema, used: usedSchema }),
  z.object({
    state: z.literal("done"),
    notes: z.object({
      title: z.string(),
      summary: z.string(),
      decisions: z.array(z.string()),
      tasks: z.array(z.object({ text: z.string(), who: z.string(), when: z.string() })),
    }),
    used: usedSchema,
  }),
]);
export type Written = z.infer<typeof writtenSchema>;

export const upcomingSchema = z.object({
  /** False when the calendar could not be read. */
  read: z.boolean(),
  meetings: z.array(z.object({ title: z.string(), link: z.string(), startsAt: z.number() })),
});
export type Upcoming = z.infer<typeof upcomingSchema>;

type Api = Pick<HermesApi, "request">;
const path = (name: string) => `/api/plugins/${PLUGIN}/meetings/${name}`;

export const state = (api: Api, profile: string, meeting: string): Promise<MeetingState> =>
  api.request("POST", path("state"), { body: { profile, meeting }, schema: meetingStateSchema });

export const leave = (api: Api, profile: string, meeting: string): Promise<MeetingState> =>
  api.request("POST", path("leave"), {
    body: { profile, meeting },
    schema: meetingStateSchema,
    timeoutMs: LEAVE_TIMEOUT_MS,
  });

/** The words from line `after` on; `next` is where the next part begins. */
export const words = (api: Api, profile: string, meeting: string, after: number) =>
  api.request("POST", path("words"), {
    body: { profile, meeting, after },
    schema: meetingWordsSchema,
  });

/** Deletes what the Bot's computer keeps of an ended call. */
export const forget = (api: Api, profile: string, meeting: string) =>
  api.request("POST", path("forget"), {
    body: { profile, meeting },
    schema: z.object({ forgotten: z.boolean() }),
  });

/** Deletes the words on the Bot's computer that nobody fetched within the days the page promises. */
export const sweep = (api: Api, profile: string) =>
  api.request("POST", path("sweep"), {
    body: { profile },
    schema: z.object({ swept: z.boolean() }),
  });

/** Starts writing the notes with the Bot's own model; the same `job` asked twice starts one. */
export const write = (
  api: Api,
  profile: string,
  asked: { job: string; language: string; words: { who: string; said: string }[] },
) =>
  api.request("POST", path("write"), {
    body: { profile, ...asked },
    schema: z.object({ started: z.boolean() }),
  });

export const written = (api: Api, profile: string, job: string): Promise<Written> =>
  api.request("POST", path("written"), { body: { profile, job }, schema: writtenSchema });

/** Ends a writing, or drops its result once it is kept. */
export const drop = (api: Api, profile: string, job: string) =>
  api.request("POST", path("drop"), {
    body: { profile, job },
    schema: z.object({ dropped: z.boolean() }),
  });

/** The Google Meet calls of the next day in one connected calendar. */
export const upcoming = (api: Api, profile: string, alias: string | null): Promise<Upcoming> =>
  api.request("POST", path("upcoming"), {
    body: { profile, alias },
    schema: upcomingSchema,
    timeoutMs: CALENDAR_TIMEOUT_MS,
  });
