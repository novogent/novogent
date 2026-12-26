import { z } from "zod";

import { modelChoiceSchema } from "./accounts.ts";
import { botIdSchema } from "./bots.ts";
import { secret } from "./secret.ts";

/**
 * What a Bot remembers: Hermes's built-in memory of the Bot's profile, one entry per note. `work`
 * notes are about the work (Hermes's `MEMORY.md`), `people` notes about the people the Bot works
 * with (`USER.md`).
 */
export const memoryKindSchema = z.enum(["work", "people"]);
export type MemoryKind = z.infer<typeof memoryKindSchema>;

/** An entry's id names its text: a write to an entry that changed since it was read is refused. */
export const memoryEntryIdSchema = z
  .string()
  .regex(/^memory:(memory|profile):\d{1,6}:[0-9a-f]{12}$/, "A memory entry id from memory.list");

export const memoryEntrySchema = z.object({
  id: memoryEntryIdSchema,
  kind: memoryKindSchema,
  text: z.string(),
});
export type MemoryEntry = z.infer<typeof memoryEntrySchema>;

/** One kind's room: characters used of its budget, and whether Hermes keeps that kind at all. */
export const memoryRoomSchema = z.object({
  used: z.number().int().nonnegative(),
  limit: z.number().int().positive().nullable(),
  on: z.boolean(),
});
export type MemoryRoom = z.infer<typeof memoryRoomSchema>;

export const memoryOverviewSchema = z.object({
  /** In Hermes's order: work notes first, each kind oldest first. */
  entries: z.array(memoryEntrySchema),
  room: z.object({ work: memoryRoomSchema, people: memoryRoomSchema }),
  /** The external memory service the Bot also uses, for the details line; null when built in. */
  service: z.string().nullable(),
});
export type MemoryOverview = z.infer<typeof memoryOverviewSchema>;

export const memoryTextSchema = z.string().trim().min(1).max(20_000);

/** How the Bot learns on its own: Hermes's background review and its approval gates. */
export const learningSettingsSchema = z.object({
  review: z.boolean(),
  askMemory: z.boolean(),
  askSkills: z.boolean(),
});
export type LearningSettings = z.infer<typeof learningSettingsSchema>;

export const pendingWriteKindSchema = z.enum(["memory", "skills"]);
export const pendingWriteIdSchema = z.string().regex(/^[0-9a-f]{8}$/);

/** A memory or skill write waiting for a person's answer. */
export const pendingWriteSchema = z.object({
  id: pendingWriteIdSchema,
  kind: pendingWriteKindSchema,
  action: z.string(),
  summary: z.string(),
  text: z.string().nullable(),
  background: z.boolean(),
  at: z.number(),
});
export type PendingWrite = z.infer<typeof pendingWriteSchema>;

export const learningSchema = z.object({
  settings: learningSettingsSchema,
  pending: z.array(pendingWriteSchema),
  /**
   * Several people work with the Bot, so Hermes's own memory, its search of past chats and its
   * review after a turn are off.
   */
  keptApart: z.boolean(),
});
export type Learning = z.infer<typeof learningSchema>;

/**
 * A memory kept in the company's memory service (ADR-026): `company`, `bot:<Bot ID>`,
 * `group:<room id>` or `person:<user id>`. The server checks the form and who may open it.
 */
export const memoryKeySchema = z.string().min(1).max(200);
export type MemoryKey = z.infer<typeof memoryKeySchema>;

/**
 * Which teams learn from a Bot's conversations on their own: none, the nearest one (the team the
 * Bot leads or reports into), or every team it is in. Each one costs a model call more per turn.
 */
export const teamLearningSchema = z.enum(["off", "nearest", "every"]);
export type TeamLearningChoice = z.infer<typeof teamLearningSchema>;

/** One of the installation's own memory workspaces: its id and whether a key is saved. */
export const memorySpaceSchema = z.object({
  workspace: z.string(),
  keySaved: z.boolean(),
});
export type MemorySpace = z.infer<typeof memorySpaceSchema>;

/** A linked workspace from another computer, which this installation may read. */
export const linkedMemorySpaceSchema = z.object({
  id: z.string(),
  label: z.string(),
  workspace: z.string(),
});
export type LinkedMemorySpace = z.infer<typeof linkedMemorySpaceSchema>;

/** Whether the company's memory service is on, and how it is set up. */
export const memoryServiceSchema = z.object({
  on: z.boolean(),
  /** The service's address; shown to the superadmin only, null for everyone else. */
  url: z.string().nullable(),
  /**
   * The workspaces configured for this computer without keys: the two own workspaces only for the
   * superadmin, and every signed-in person sees the linked workspaces they may read.
   */
  spaces: z
    .object({
      company: memorySpaceSchema.nullable(),
      private: memorySpaceSchema.nullable(),
      linked: z.array(linkedMemorySpaceSchema),
    })
    .nullable(),
  /** The Bot that reviews the day's conversations and keeps memory tidy; it stays while memory is off. */
  memoryBot: botIdSchema.nullable(),
  /** How much recalled memory a turn may take, in tokens. */
  recallTokens: z.number().int().positive(),
  teamLearning: teamLearningSchema,
  connectedAt: z.number().nullable(),
  /** When the service stopped answering; null while it answers. */
  silentSince: z.number().nullable(),
});
export type MemoryServiceStatus = z.infer<typeof memoryServiceSchema>;

/**
 * The models the memory service works with, and what its Honcho is set up with to reach them:
 * `address` is the base URL of its OpenAI client (`LLM_OPENAI_BASE_URL`, and the embedding base
 * URL), `key` its API key. Shown to the superadmin only.
 */
export const memoryModelSchema = z.object({
  address: z.string(),
  key: secret(z.string()),
  chat: modelChoiceSchema.nullable(),
  embedding: modelChoiceSchema.nullable(),
});
export type MemoryModel = z.infer<typeof memoryModelSchema>;

/** What keeps Novogent from running memory's Honcho on its own machine. */
export const memoryHostBlockedSchema = z.enum([
  "notInstalled",
  "unsupported",
  "noDocker",
  "dockerStopped",
  "dockerDenied",
]);
export type MemoryHostBlocked = z.infer<typeof memoryHostBlockedSchema>;

/** Why a setup of memory's Honcho on this machine stopped. */
export const memoryHostProblemSchema = z.enum([
  ...memoryHostBlockedSchema.options,
  "memoryOn",
  "noModels",
  "portsBusy",
  "download",
  "start",
  "timeout",
  "connect",
  "failed",
]);
export type MemoryHostProblem = z.infer<typeof memoryHostProblemSchema>;

/** The steps of that setup: Docker checked, Honcho downloaded, started, answering, memory on. */
export const memoryHostStepSchema = z.enum(["check", "download", "start", "wait", "connect"]);

export const memoryHostSetupSchema = z.discriminatedUnion("state", [
  z.object({ state: z.literal("idle") }),
  z.object({ state: z.literal("running"), step: memoryHostStepSchema }),
  z.object({ state: z.literal("failed"), problem: memoryHostProblemSchema }),
]);
export type MemoryHostSetup = z.infer<typeof memoryHostSetupSchema>;

/** Whether Novogent runs memory's Honcho on its own machine, and the setup that runs or failed. */
export const memoryHostSchema = z.object({
  blocked: memoryHostBlockedSchema.nullable(),
  /** Novogent set a Honcho up on this machine before. */
  installed: z.boolean(),
  setup: memoryHostSetupSchema,
});
export type MemoryHost = z.infer<typeof memoryHostSchema>;

/** What a setup reports as it goes; it ends with `done` or `failed`. */
export const memoryHostEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("step"), step: memoryHostStepSchema }),
  z.object({ type: z.literal("failed"), problem: memoryHostProblemSchema }),
  /** Memory is on; `failed` names the Bots that kept built-in memory. */
  z.object({ type: z.literal("done"), failed: z.array(botIdSchema) }),
]);
export type MemoryHostEvent = z.infer<typeof memoryHostEventSchema>;

/** A change of the memory service's models; a kind left out keeps its model, null clears it. */
export const embeddingModelsInputSchema = z.object({ service: modelChoiceSchema.shape.service });

/** An embedding model a service offers. */
export const embeddingModelSchema = z.object({
  id: z.string(),
  name: z.string(),
  /** US dollars per million tokens read, as the service lists it; null when it lists none. */
  price: z.number().nonnegative().nullable(),
  /** The most tokens one text may hold; null when the service does not say. */
  context: z.number().int().positive().nullable(),
});
export type EmbeddingModel = z.infer<typeof embeddingModelSchema>;

/**
 * Whether a service makes embeddings at all, its embedding models, the one Novogent suggests, and
 * the vector size memory needs.
 */
export const embeddingModelsSchema = z.object({
  embeds: z.boolean(),
  models: z.array(embeddingModelSchema),
  recommended: z.string().nullable(),
  dimensions: z.number().int().positive(),
});
export type EmbeddingModels = z.infer<typeof embeddingModelsSchema>;

export const setMemoryModelInputSchema = z.object({
  chat: modelChoiceSchema.nullable().optional(),
  embedding: modelChoiceSchema.nullable().optional(),
});

/** A Honcho workspace and its workspace-scoped key on a first connection. */
export const memoryWorkspaceInputSchema = z.object({
  workspace: z.string().trim().min(1).max(500),
  key: secret(z.string().trim().min(1).max(4000)).optional(),
});
export type MemoryWorkspaceInput = z.infer<typeof memoryWorkspaceInputSchema>;

/** A linked read-only workspace from another computer. */
export const addLinkedMemorySpaceSchema = z.object({
  label: z.string().trim().min(1).max(120),
  workspace: z.string().trim().min(1).max(500),
  key: secret(z.string().trim().min(1).max(4000)),
});
export type AddLinkedMemorySpace = z.infer<typeof addLinkedMemorySpaceSchema>;

export const RECALL_TOKENS_MIN = 300;
export const RECALL_TOKENS_MAX = 4000;
export const recallTokensSchema = z.number().int().min(RECALL_TOKENS_MIN).max(RECALL_TOKENS_MAX);

/** One fact a memory keeps. A Bot's memory also holds what it knows about someone else (`about`). */
export const learnedFactSchema = z.object({
  id: z.string(),
  text: z.string(),
  createdAt: z.string(),
  /** Whom the fact is about, as a memory key, with a person's name; null when about the memory itself. */
  about: z.object({ key: z.string(), name: z.string().nullable() }).nullable(),
  /** The last day it holds, on the company's clock; null for one that stays. */
  until: z.iso.date().nullable().default(null),
  /** A Bot inferred that day from the words rather than read it in them. */
  guessed: z.boolean().default(false),
  /** That day has passed, and the fact is in use until a person says it is over: it is about health. */
  asks: z.boolean().default(false),
});
export type LearnedFact = z.infer<typeof learnedFactSchema>;

export const learnedFactTextSchema = z.string().trim().min(1).max(2000);
/** A fact's last day, `2027-01-06`. */
export const factUntilSchema = z.iso.date();

/** One recorded change to a memory, newest first, with what it replaced. */
export const memoryChangeSchema = z.object({
  id: z.string(),
  at: z.number(),
  actor: z.object({
    kind: z.enum(["person", "bot", "system"]),
    id: z.string().nullable(),
    name: z.string().nullable(),
  }),
  before: z.string().nullable(),
  after: z.string().nullable(),
  /** The last day the change left the fact with. */
  until: z.string().nullable().default(null),
  /** Only the last day changed, not the words. */
  dated: z.boolean().default(false),
  undone: z.boolean(),
  undoes: z.string().nullable(),
  /** Only a fact's latest change can be undone. */
  undoable: z.boolean(),
});
export type MemoryChange = z.infer<typeof memoryChangeSchema>;

/**
 * What stands under a reply about memory: how many facts the Bot was given for the message
 * (`used`), or a change it made to a memory while it answered (`wrote`).
 */
export const replyNoteSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("used"),
    id: z.string(),
    botId: botIdSchema,
    at: z.number(),
    /** The facts among them the asker may open. */
    count: z.number().int().positive(),
  }),
  z.object({
    kind: z.literal("wrote"),
    id: z.string(),
    botId: botIdSchema,
    at: z.number(),
    /** The recorded change, which `memory.undoChange` takes. */
    change: z.string(),
    act: z.enum(["saved", "changed", "forgot"]),
    /** Whether it is still the fact's latest change, or what came after it. */
    state: z.enum(["latest", "undone", "changed", "forgotten"]),
    /** The fact's words as they are now; null once it is gone. */
    text: z.string().nullable(),
  }),
]);
export type ReplyNote = z.infer<typeof replyNoteSchema>;

/** A fact behind a reply as it stands now. */
export const replyFactSchema = z.object({
  note: z.string(),
  /** Names the fact within its note, by the id it had at the time. */
  key: z.string(),
  memory: memoryKeySchema,
  /** Null once it was forgotten. */
  fact: learnedFactSchema.nullable(),
  /** Who noted or changed it last; null for what memory concluded from conversations by itself. */
  by: memoryChangeSchema.shape.actor.nullable(),
});
export type ReplyFact = z.infer<typeof replyFactSchema>;

/** How many members of one kind the company has, and the notes their memories hold together. */
export const memoryTallySchema = z.object({
  members: z.number().int().nonnegative(),
  notes: z.number().int().nonnegative(),
});
export type MemoryTally = z.infer<typeof memoryTallySchema>;

/**
 * What the company's memory holds and how it changed: the notes of the company's own memory and of
 * its teams', people's and Bots' memories (teams and Bots null while Hermes cannot list the Bots),
 * the changes made since the start of the asker's day, and the latest change the asker may see.
 */
export const memorySummarySchema = z.object({
  notes: z.object({
    company: z.number().int().nonnegative(),
    teams: memoryTallySchema.nullable(),
    people: memoryTallySchema,
    bots: memoryTallySchema.nullable(),
  }),
  changes: z.object({
    today: z.number().int().nonnegative(),
    latest: memoryChangeSchema.nullable(),
  }),
});
export type MemorySummary = z.infer<typeof memorySummarySchema>;
