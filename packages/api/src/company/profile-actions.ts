import { hostTarget } from "./callbacks";

import { transfer, transferCommand } from "../files/attachments";
import {
  accounts,
  answerStyles,
  botModels,
  checkpoints,
  company,
  display,
  novogentPlugin,
  parking,
  plansOnly,
  profiles,
  provision,
  routines,
  skillWriting,
  terminalBackends,
  type HermesHub,
} from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { answerStyleOf, storedAnswerStyle } from "../answer-style";
import { botStarters, lookRecords, setupRecords, starterRecords } from "../bot-record";
import {
  botDetailsSchema,
  botDraftSchema,
  botLookSchema,
  botWeekSchema,
  profileNameSchema,
  newProfileNameSchema,
  BOT_FILE_MAX_BYTES,
  type AnswerStyle,
  type BotAvatar,
  type BotLook,
} from "../schemas/bots";
import { approvalModeSchema } from "../schemas/company";
import { commandPlaceNameSchema } from "../schemas/computer";
import type { Starter } from "../schemas/starters";
import { topicIdSchema } from "../schemas/topics";
import { controlBudget } from "./budget-actions";
import { toldDifference, toldSchema, type Told } from "./told";

export const editDraft = botDraftSchema.partial({ soul: true });
const changeSchema = z.strictObject({ before: toldSchema, after: toldSchema }).nullable();

const opening = z.strictObject({
  name: newProfileNameSchema,
  key: provision.request,
  /** Where its commands run from the first one on; left out, on the home itself, as Hermes makes it. */
  place: commandPlaceNameSchema.optional(),
});
export const newProfile = opening.extend({
  op: z.literal("create"),
  role: botDraftSchema.shape.role,
  resume: hostTarget.shape.proof.optional(),
  soul: botDraftSchema.shape.soul,
});
export const archiveHeader = opening.extend({
  op: z.literal("open"),
  mode: z.enum(["duplicate", "import"]),
  size: z.int().positive().max(BOT_FILE_MAX_BYTES),
  hash: z.string().regex(/^[0-9a-f]{64}$/),
});
export const archiveCommand = transferCommand(archiveHeader);
export const archiveReceipt = transfer.extend({
  offset: z.int().nonnegative(),
  upload: provision.receipt.nullable(),
});

const placeStatus = async (hub: HermesHub, profile: string, place: string) =>
  (await terminalBackends.listBackends(hub.api, profile)).backends.find(
    ({ name }) => name === place,
  )?.status;
const noSuchPlace = () =>
  new ORPCError("CONFLICT", {
    message: "The place for this Bot's commands is not ready on this computer, so no Bot was made.",
  });

export async function beginProfile(
  hub: HermesHub,
  action: z.infer<typeof newProfile> | (z.infer<typeof archiveHeader> & { bytes: Uint8Array }),
) {
  const { name, key, place } = action;
  if (action.op === "create" && action.resume)
    return provision.resume(hub, name, key, action.resume);
  // What this computer lacks altogether is refused before a Bot is made for it.
  if (place && (await placeStatus(hub, "default", place)) === "unavailable") throw noSuchPlace();
  await novogentPlugin.requireInstalled(hub).catch(() => {
    throw new ORPCError("PRECONDITION_FAILED", {
      message: "Novogent's Hermes plugin is not installed.",
    });
  });
  return provision
    .begin(hub, name, key, async () => {
      if (action.op === "create")
        await profiles.createProfile(hub, { name, description: action.role, soul: action.soul });
      else await profiles.importProfile(hub, action.bytes, name, action.mode);
      if (!place) return;
      try {
        // A place's settings and a plugin's own places are each profile's, so only this one can tell.
        if ((await placeStatus(hub, name, place)) !== "ready") throw noSuchPlace();
        await terminalBackends.selectBackend(hub.api, name, place);
      } catch (error) {
        // A Bot that could not be moved must not stay behind with its commands on the home itself.
        await profiles.deleteProfile(hub, name);
        throw error;
      }
    })
    .catch((error: unknown) => {
      if (error instanceof profiles.ProfileRefused)
        throw new ORPCError("CONFLICT", { message: "Hermes refused this Bot." });
      throw error;
    });
}
export const profileAction = z.discriminatedUnion("op", [
  newProfile,
  z.strictObject({ op: z.literal("shareSkills") }),
  z.strictObject({
    op: z.literal("completed"),
    key: provision.request,
    step: provision.stage.or(z.literal("finish")),
    look: botLookSchema,
  }),
  z.strictObject({ op: z.literal("details") }),
  /** `chat` is the conversation to count; null counts none and reads the costs alone. */
  z.strictObject({
    op: z.literal("week"),
    chat: z.strictObject({ topic: topicIdSchema.nullable() }).nullable(),
  }),
  z.strictObject({ op: z.literal("edit"), draft: editDraft.strict() }),
  z.strictObject({ op: z.literal("instructions"), wanted: toldSchema.strict() }),
  z.strictObject({ op: z.literal("tools") }),
  z.strictObject({ op: z.literal("memory"), on: z.boolean() }),
  z.strictObject({
    op: z.literal("join"),
    reviewer: profileNameSchema.nullable(),
    approvalMode: approvalModeSchema,
    fileSnapshots: z.boolean(),
    duplicateOf: hostTarget.optional(),
  }),
  z.strictObject({ op: z.literal("look"), draft: editDraft.strict(), chat: z.boolean() }),
  z.strictObject({ op: z.literal("model") }),
  z.strictObject({ op: z.literal("finish") }),
  z.strictObject({ op: z.literal("park") }),
  z.strictObject({ op: z.literal("unpark") }),
  z.strictObject({ op: z.literal("delete") }),
]);
export type ProfileAction = z.infer<typeof profileAction>;
export const profileResult = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("create"), receipt: provision.receipt }),
  z.strictObject({ op: z.literal("shareSkills") }),
  z.strictObject({ op: z.literal("completed") }),
  z.strictObject({
    op: z.literal("details"),
    details: botDetailsSchema
      .omit({ bot: true, starters: true })
      .extend({ model: z.string().nullable() }),
  }),
  z.strictObject({ op: z.literal("week"), week: botWeekSchema }),
  z.strictObject({ op: z.literal("edit"), look: botLookSchema, change: changeSchema }),
  z.strictObject({ op: z.literal("instructions"), change: changeSchema }),
  z.strictObject({ op: z.literal("tools"), on: z.boolean() }),
  z.strictObject({ op: z.literal("memory") }),
  z.strictObject({ op: z.literal("join"), on: z.boolean() }),
  z.strictObject({ op: z.literal("look"), look: botLookSchema }),
  z.strictObject({ op: z.literal("model") }),
  z.strictObject({ op: z.literal("finish") }),
  z.strictObject({ op: z.literal("park") }),
  z.strictObject({ op: z.literal("unpark") }),
  z.strictObject({ op: z.literal("delete") }),
]);
export type ProfileResult = z.output<typeof profileResult>;

/** Every part of what a Bot is told, as Hermes holds them. */
async function readTold(hub: HermesHub, profile: string): Promise<Required<Told>> {
  const [{ soul }, style, row] = await Promise.all([
    profiles.describeProfile(hub, profile),
    answerStyles.readAnswerStyle(hub.api, profile),
    profiles.readProfileRow(hub, profile),
  ]);
  return { soul, answerStyle: answerStyleOf(style), starters: botStarters(row) };
}

/**
 * Writes the name and colour, and the fields asked for: what the Bot is told (its instructions, how
 * it answers and its starters) and its purpose. A Hermes that cannot keep the look still leaves a
 * working Bot.
 */
async function saveLook(
  hub: HermesHub,
  profile: string,
  draft: {
    name: string;
    hue: number;
    role: string;
    template: string | null;
    soul?: string;
    answerStyle?: AnswerStyle;
    avatar?: BotAvatar;
    /** When its picture was set, or null once taken off; left out, the record stays as it is. */
    image?: number | null;
    /** Null goes back to the starters of its template; left out, they stay as they are. */
    starters?: Starter[] | null;
  },
): Promise<BotLook> {
  const { look } = await profiles.configureProfile(hub, profile, {
    uiMeta: (row) => lookRecords(row, draft),
    ...(draft.soul !== undefined ? { soul: draft.soul } : {}),
    ...(draft.answerStyle ? { answerStyle: storedAnswerStyle(draft.answerStyle) } : {}),
    description: draft.role,
  });
  return look;
}

/**
 * A new Bot's computer starts by itself when the Bot works on it, and its browser opens there. Only
 * on a host that gives Bots a screen: elsewhere a visible browser would open on the host's desktop.
 */
async function computerOnByDefault(hub: HermesHub, profile: string): Promise<void> {
  const status = await display.screenStatus(hub.bot(profile)).catch(() => null);
  if (status?.supported) await display.setBrowserOnScreen(hub.api, profile, true);
}

/**
 * Puts the picture on the Bot, or takes it off for null. Returns the stamp its look records: when
 * it was set, null once taken off, undefined when this Hermes cannot keep pictures.
 */
async function wearImage(
  hub: HermesHub,
  profile: string,
  image: string | null,
): Promise<number | null | undefined> {
  const saved = await profiles.setProfileImage(hub, profile, image).catch((error: unknown) => {
    if (error instanceof profiles.ProfileImageRefused) {
      throw new ORPCError("BAD_REQUEST", { message: "Hermes did not keep this picture." });
    }
    throw error;
  });
  if (saved === "unavailable") return undefined;
  return image ? Date.now() : null;
}

const DAY_MS = 86_400_000;
const WEEK_PAGES = 4;
const PAGE_ROWS = 500;

/** Transcript times arrive in seconds; anything already in milliseconds passes through. */
const epochMs = (value: number) => (value < 1e12 ? value * 1000 : value);

async function week(hub: HermesHub, profile: string, chat: { topic: string | null } | null) {
  const bot = hub.bot(profile);
  const since = Date.now() - 8 * DAY_MS;
  const messages: number[] = [];
  const tools = new Map<string, number>();
  let cursor: string | undefined;
  for (let page = 0; chat && page < WEEK_PAGES; page += 1) {
    const { rows, nextCursor } = await bot.history({
      limit: PAGE_ROWS,
      topic: chat.topic,
      ...(cursor ? { cursor } : {}),
    });
    let older = false;
    for (const row of rows) {
      if (row.timestamp == null) continue;
      const at = epochMs(row.timestamp);
      if (at < since) {
        older = true;
        continue;
      }
      if (row.role === "user" && row.row_kind !== "compaction") messages.push(at);
      if (row.role === "tool" && row.name) tools.set(row.name, (tools.get(row.name) ?? 0) + 1);
    }
    if (older || !nextCursor) break;
    cursor = nextCursor;
  }
  const costs = await botModels.botDailyCosts(hub, profile, 31).catch(() => []);
  return {
    messages,
    tools: [...tools].map(([name, count]) => ({ name, count })),
    costs,
  };
}

const PUT_AWAY = "This Bot was deleted in Novogent and can still be restored.";

/**
 * Stops everything a Bot does and keeps all it has: new turns are refused, running ones end, its
 * routines are paused and Hermes serves none of its chats or messaging apps. A part that fails takes
 * the others back, so a Bot is never left half stopped.
 */
async function putAway(hub: HermesHub, profile: string): Promise<void> {
  const jobs = new routines.HermesRoutines(hub.api);
  const paused: string[] = [];
  try {
    await controlBudget(hub, profile, { op: "stop", reason: PUT_AWAY });
    // A Bot whose chats do not answer can be deleted too: parking it below ends what still runs.
    await controlBudget(hub, profile, { op: "interrupt", reason: PUT_AWAY }).catch(() => undefined);
    for (const job of await jobs.list(profile)) {
      if (job.enabled === false) continue;
      await jobs.setEnabled(profile, job.id, false);
      paused.push(job.id);
    }
    await parking.parkProfile(hub, profile);
  } catch (error) {
    await parking.unparkProfile(hub, profile).catch(() => undefined);
    for (const id of paused) await jobs.setEnabled(profile, id, true).catch(() => undefined);
    await controlBudget(hub, profile, { op: "resume" }).catch(() => undefined);
    throw error;
  }
}

export async function atProfile(
  hub: HermesHub,
  profile: string,
  action: ProfileAction,
): Promise<ProfileResult> {
  const { op } = action;
  switch (op) {
    case "create":
      if (profile !== "default") throw new ORPCError("FORBIDDEN");
      return { op, receipt: await beginProfile(hub, action) };
    case "shareSkills":
      await skillWriting.shareForNewBot(hub, profile);
      return { op };
    case "completed":
      await provision.completed(hub, profile, action.key, action.step, action.look);
      return { op };
    case "details": {
      const [described, style, busyInput] = await Promise.all([
        profiles.describeProfile(hub, profile),
        answerStyles.readAnswerStyle(hub.api, profile),
        profiles.readBusyInput(hub, profile).catch(() => null),
      ]);
      const { model, soul, provider, skills } = described;
      return {
        op,
        details: { model, soul, provider, skills, answerStyle: answerStyleOf(style), busyInput },
      };
    }
    case "week":
      return { op, week: await week(hub, profile, action.chat) };
    case "instructions": {
      const { wanted } = action;
      const change = toldDifference(await readTold(hub, profile), wanted);
      if (!change) return { op: "instructions", change: null };
      const { soul, answerStyle, starters } = change.after;
      await profiles
        .configureProfile(hub, profile, {
          ...(starters !== undefined ? { uiMeta: (row) => starterRecords(row, starters) } : {}),
          ...(soul !== undefined ? { soul } : {}),
          ...(answerStyle ? { answerStyle: storedAnswerStyle(answerStyle) } : {}),
        })
        .then(({ look }) => {
          if (starters !== undefined && look === "unavailable")
            throw new ORPCError("CONFLICT", { message: "This Hermes cannot keep starters." });
        })
        .catch(async (error: unknown) => {
          // The write can land and the prompt refresh after it fail; a change that landed is recorded.
          if (toldDifference(await readTold(hub, profile), change.after)) throw error;
        });

      return { op, change };
    }
    case "edit":
    case "look": {
      const { image: picture, ...fields } = action.draft;
      const { soul, answerStyle, starters } = fields;
      const before =
        op === "look" || (soul === undefined && answerStyle === undefined && starters === undefined)
          ? null
          : await readTold(hub, profile);
      const image = picture === undefined ? undefined : await wearImage(hub, profile, picture);
      const saved =
        action.op === "look" && action.chat
          ? (
              await profiles.configureProfile(hub, profile, {
                uiMeta: (row) => setupRecords(row, fields),
              })
            ).look
          : await saveLook(hub, profile, { ...fields, ...(image !== undefined ? { image } : {}) });
      const look = picture !== undefined && image === undefined ? "unavailable" : saved;
      if (op === "look") return { op, look };
      // The starters are kept with the look, so a Hermes without room for it keeps none.
      const kept = saved === "saved" ? { starters } : {};
      const change = before ? toldDifference(before, { soul, answerStyle, ...kept }) : null;
      return { op, look, change };
    }
    case "tools":
      return { op, on: await novogentPlugin.isEnabled(hub, profile) };
    case "memory":
      await novogentPlugin.setMemoryProvider(hub, profile, action.on);
      return { op };
    case "join": {
      const original = action.duplicateOf;
      if (
        original &&
        !(await hub.discover([original.name])).profiles.some(
          (row) => row.profile.name === original.name && row.proof === original.proof,
        )
      )
        throw new ORPCError("CONFLICT");
      await novogentPlugin.requireInstalled(hub);
      await novogentPlugin.enable(hub, profile);
      await company.setApprovalMode(hub.api, profile, action.approvalMode);
      await checkpoints.setFileSnapshots(hub.api, profile, action.fileSnapshots);
      await company.joinCompanySkills(hub, profile, action.reviewer, original?.name);
      await company.noHermesSuggestions(hub.api, profile);
      await company.widenSkillIndex(hub, profile);
      await company.keepGuide(hub, profile);
      await profiles.refreshPromptsAfterSave(hub, profile);
      return { op, on: await novogentPlugin.isEnabled(hub, profile) };
    }
    case "model":
      await accounts.followMain(hub, profile);
      await plansOnly.followPlansOnly(hub, profile);
      return { op };
    case "finish":
      await computerOnByDefault(hub, profile);
      return { op };
    case "park":
      if (profile === "default") throw new ORPCError("FORBIDDEN");
      await putAway(hub, profile);
      return { op };
    case "unpark":
      // Its routines stay paused: what they missed meanwhile is a person's to decide on.
      await parking.unparkProfile(hub, profile);
      await controlBudget(hub, profile, { op: "resume" });
      return { op };
    case "delete":
      if (profile === "default") throw new ORPCError("FORBIDDEN");
      await profiles.deleteProfile(hub, profile);
      return { op };
  }
}
