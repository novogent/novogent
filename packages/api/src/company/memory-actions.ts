import {
  apart,
  HermesApiError,
  NoSuchBot,
  learning,
  memory,
  reach,
  sessionPeer,
  sessionSource,
  type HermesHub,
} from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { profileNameSchema } from "../schemas/bots";
import { chatReachSchema } from "../schemas/company";
import {
  learningSchema,
  learningSettingsSchema,
  memoryEntryIdSchema,
  memoryEntrySchema,
  memoryOverviewSchema,
  memoryRoomSchema,
  memoryTextSchema,
  pendingWriteIdSchema,
  pendingWriteKindSchema,
  pendingWriteSchema,
  type MemoryKind,
  type MemoryOverview,
} from "../schemas/memory";

/** The folder of one person's notes with a Bot, as `notesFolder` names it. */
const notesFolderSchema = z.string().regex(/^[0-9a-f]{32}$/);

/** Only the verified binding can select the profile whose files and sessions Hermes opens. */
export const memoryAction = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("list") }),
  z.strictObject({ op: z.literal("edit"), id: memoryEntryIdSchema, text: memoryTextSchema }),
  z.strictObject({ op: z.literal("forget"), id: memoryEntryIdSchema }),
  z.strictObject({ op: z.literal("forgetAll") }),
  z.strictObject({ op: z.literal("learning") }),
  z.strictObject({
    op: z.literal("setLearning"),
    change: learningSettingsSchema.strict().partial(),
  }),
  z.strictObject({
    op: z.literal("answerWrite"),
    kind: pendingWriteKindSchema,
    id: pendingWriteIdSchema,
    apply: z.boolean(),
  }),
  z.strictObject({ op: z.literal("sessions") }),
  z.strictObject({ op: z.literal("sessionSource"), session: z.string().min(1).max(512) }),
  z.strictObject({ op: z.literal("sessionPeer"), session: z.string().min(1).max(512) }),
  z.strictObject({ op: z.literal("keepApart"), notes: notesFolderSchema.nullable() }),
  z.strictObject({ op: z.literal("setReach"), reach: chatReachSchema.strict() }),
]);
export type MemoryAction = z.infer<typeof memoryAction>;

const roomSchema = memoryRoomSchema.strict();
const overview = memoryOverviewSchema.strict().extend({
  entries: z.array(memoryEntrySchema.strict()),
  room: z.strictObject({ work: roomSchema, people: roomSchema }),
});
const settingsSchema = learningSettingsSchema.strict();
const review = learningSchema.strict().extend({
  settings: settingsSchema,
  pending: z.array(pendingWriteSchema.strict()),
});

const session = z.object({
  id: z.string(),
  title: z.string().nullish(),
  source: z.string().nullish(),
  last_active: z.number().nullish(),
  message_count: z.number().nullish(),
});
const peerField = z.string().max(500).nullable();
const peerSchema = z.strictObject({
  source: peerField,
  createdSource: peerField,
  userId: peerField,
  chatId: peerField,
  chatType: peerField,
});
const sessionLimit = 100;
const sessionList = z.object({
  sessions: z.array(session.extend({ profile: profileNameSchema.optional() })).max(sessionLimit),
});

export const memoryResult = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("list"), overview }),
  z.strictObject({
    op: z.literal("edit"),
    outcome: z.enum(["saved", "MEMORY_CHANGED", "MEMORY_FULL"]),
  }),
  z.strictObject({ op: z.literal("forget"), outcome: z.enum(["forgotten", "MEMORY_CHANGED"]) }),
  z.strictObject({ op: z.literal("forgetAll"), forgotten: z.literal(true) }),
  z.strictObject({ op: z.literal("learning"), review }),
  z.strictObject({ op: z.literal("setLearning"), settings: settingsSchema }),
  z.strictObject({
    op: z.literal("answerWrite"),
    outcome: z.enum(["answered", "WRITE_REFUSED", "BOT_BUSY"]),
  }),
  z.strictObject({
    op: z.literal("sessions"),
    sessions: z.array(session.strict()).max(sessionLimit),
  }),
  /** Null when the profile holds no such session. */
  z.strictObject({ op: z.literal("sessionSource"), source: z.string().max(200).nullable() }),
  z.strictObject({ op: z.literal("sessionPeer"), peer: peerSchema.nullable() }),
  z.strictObject({ op: z.literal("keepApart"), kept: z.literal(true) }),
  z.strictObject({ op: z.literal("setReach"), set: z.literal(true) }),
]);
export type MemoryResult = z.infer<typeof memoryResult>;

const KIND: Record<memory.MemoryFile, MemoryKind> = { memory: "work", profile: "people" };

/** Characters the way Hermes counts them: code points, entries joined with its delimiter. */
const length = (text: string) => Array.from(text).length;

function toOverview(read: Awaited<ReturnType<typeof memory.readMemory>>): MemoryOverview {
  const room = (file: memory.MemoryFile) => {
    const texts = read.entries.filter((entry) => entry.file === file).map((entry) => entry.text);
    return {
      used: texts.length ? length(texts.join(memory.MEMORY_ENTRY_DELIMITER)) : 0,
      limit: read.settings.limit[file],
      on: read.settings.on[file],
    };
  };
  return {
    entries: read.entries.map((entry) => ({
      id: entry.id,
      kind: KIND[entry.file],
      text: entry.text,
    })),
    room: { work: room("memory"), people: room("profile") },
    service: read.settings.provider,
  };
}

async function applyMemory(
  hub: HermesHub,
  profile: string,
  action: MemoryAction,
): Promise<MemoryResult> {
  const { op } = action;
  switch (op) {
    case "list":
      return { op, overview: toOverview(await memory.readMemory(hub.api, profile)) };
    case "edit":
      await memory.editMemoryEntry(hub, profile, action.id, action.text);
      return { op, outcome: "saved" };
    case "forget":
      await memory.forgetMemoryEntry(hub, profile, action.id);
      return { op, outcome: "forgotten" };
    case "forgetAll":
      await memory.forgetAllMemory(hub, profile);
      return { op, forgotten: true };
    case "learning": {
      const [settings, pending, keptApart] = await Promise.all([
        learning.learningSettings(hub.api, profile),
        learning.pendingWrites(hub.install, profile),
        apart.isKeptApart(hub.api, profile),
      ]);
      return { op, review: { settings, pending, keptApart } };
    }
    case "keepApart":
      await apart.keepApart(hub, profile, action.notes);
      return { op, kept: true };
    case "setReach":
      await reach.setChatReach(hub.api, profile, action.reach);
      return { op, set: true };
    case "setLearning":
      // Hermes's review reads a conversation and writes for everyone's, so it stays off here.
      if (action.change.review && (await apart.isKeptApart(hub.api, profile)))
        throw new ORPCError("CONFLICT");
      await learning.setLearningSettings(hub.api, profile, action.change);
      return { op, settings: await learning.learningSettings(hub.api, profile) };
    case "answerWrite":
      await learning.answerPendingWrite(
        hub.install,
        hub.bot(profile),
        action.kind,
        action.id,
        action.apply,
      );
      return { op, outcome: "answered" };
    case "sessionSource":
      return { op, source: await sessionSource(hub.api, profile, action.session) };
    case "sessionPeer":
      return { op, peer: await sessionPeer(hub.api, profile, action.session) };
    case "sessions": {
      const { sessions } = await hub.api.request("GET", "/api/sessions", {
        profile,
        query: { order: "recent", limit: sessionLimit, exclude_sources: "cron" },
        schema: sessionList,
      });
      // Hermes also supplies previews. Only the metadata used by the memory review can leave.
      return {
        op,
        sessions: sessions.map(({ profile: owner, ...row }) => {
          if (owner !== undefined && owner !== profile) throw new NoSuchBot("Wrong session owner");
          return row;
        }),
      };
    }
  }
}

export async function executeMemory(
  hub: HermesHub,
  profile: string,
  action: MemoryAction,
): Promise<MemoryResult> {
  const parsed = memoryAction.safeParse(action);
  if (!parsed.success || !profileNameSchema.safeParse(profile).success)
    throw new ORPCError("BAD_REQUEST");
  const { op } = parsed.data;
  try {
    return memoryResult.parse(await applyMemory(hub, profile, parsed.data));
  } catch (error) {
    if (op === "edit" && error instanceof memory.MemoryFullError)
      return { op, outcome: "MEMORY_FULL" };
    if ((op === "edit" || op === "forget") && error instanceof memory.MemoryEntryChangedError)
      return { op, outcome: "MEMORY_CHANGED" };
    if (op === "answerWrite") {
      if (error instanceof learning.PendingWriteRefused) return { op, outcome: "WRITE_REFUSED" };
      if (error instanceof learning.PendingWriteBusy) return { op, outcome: "BOT_BUSY" };
    }
    if (error instanceof ORPCError) throw error;
    // A host error may quote the submitted note or a pending write.
    if (error instanceof NoSuchBot) throw new ORPCError("NOT_FOUND");
    if (error instanceof HermesApiError)
      throw new ORPCError(error.status === 404 ? "NOT_FOUND" : "BAD_GATEWAY");
    if (error instanceof z.ZodError) throw new ORPCError("BAD_GATEWAY");
    throw new ORPCError("SERVICE_UNAVAILABLE");
  }
}
