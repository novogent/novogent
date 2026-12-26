import { z } from "zod";

import { boardCardSchema } from "./board.ts";
import { botIdSchema, botSchema } from "./bots.ts";
import { askSchema } from "./chat.ts";
import { botRightsSchema } from "./company.ts";
import { reviewKindSchema } from "./reports.ts";
import { sectionIdSchema } from "./section-id.ts";
import { drawnIconSchema } from "./icons.ts";
import { topicIdSchema } from "./topics.ts";

/** What a Bot is doing in its Bot Chat right now, for the roster's live line. */
export const rosterActivitySchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("thinking") }),
  z.object({ kind: z.literal("writing") }),
  z.object({
    kind: z.literal("step"),
    tool: z.string(),
    label: z.string().optional(),
    app: z.string().optional(),
  }),
  /** Helpers the Bot sent off are working while the Bot waits for them. */
  z.object({ kind: z.literal("helpers"), count: z.number().int().positive() }),
]);
export type RosterActivity = z.infer<typeof rosterActivitySchema>;

/** The Bot Chat as the server's live view of it stands. */
export const rosterLiveSchema = z.object({
  /** A reply is being written. */
  running: z.boolean(),
  activity: rosterActivitySchema.nullable(),
  /** What the Bot waits on the person for, oldest first. */
  asks: z.array(askSchema),
  /** How the last reply this server saw ended, and an id that changes with every ending. */
  ended: z
    .object({ status: z.enum(["complete", "error", "interrupted"]), seq: z.number().int() })
    .nullable(),
});
export type RosterLive = z.infer<typeof rosterLiveSchema>;

/** A chat nothing runs in. */
export const RESTING: RosterLive = { running: false, activity: null, asks: [], ended: null };

const workFields = {
  /** The routine's name, the task's or the chat's title; null when Hermes gives none (yet). */
  title: z.string().nullable(),
  /** The group chat a group turn belongs to. */
  groupId: z.string().nullable(),
  /** Where a chat runs, as Hermes names its source (`telegram`, `whatsapp`, `cli`…). */
  source: z.string().nullable(),
  /** Held by a question for whoever runs it there. */
  waiting: z.boolean(),
};

/**
 * Work a Bot is doing outside its Bot Chat, as Hermes lists it: a routine run, a task, its turn in
 * a group chat, a topic, or a chat in another app. Only a topic of the reader's own is theirs to
 * answer here.
 */
export const rosterWorkSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("routine"),
    ...workFields,
    /** Which of Novogent's reviews the routine runs; null for any other routine. */
    review: reviewKindSchema.nullable(),
  }),
  z.object({ kind: z.literal("group"), ...workFields }),
  z.object({
    kind: z.literal("chat"),
    ...workFields,
    /** Its session, by which the server decides who reads its title. No client receives it. */
    session: z.string().optional(),
    /** The reader's own topic it runs in, which opens here; absent for a chat held elsewhere. */
    topic: z.string().optional(),
  }),
  z.object({
    kind: z.literal("task"),
    ...workFields,
    /** The board card the task worker runs, with the board's progress; null when none matches. */
    card: boardCardSchema.pick({ id: true, title: true, progress: true }).nullable(),
  }),
]);
export type RosterWork = z.infer<typeof rosterWorkSchema>;

/** One Bot on the roster: who it is and what it is doing. */
export const rosterBotSchema = z.object({
  bot: botSchema,
  live: rosterLiveSchema,
  /** The Bot's work outside its Bot Chat, waiting runs first. */
  elsewhere: z.array(rosterWorkSchema),
  /**
   * The Bot Chat's newest message and when the chat last moved (ms); null before any message.
   * `stopped`: a person stopped the newest reply, so what is stored of it is news to nobody.
   * `failed`: the newest reply failed, and `text` is empty.
   */
  last: z
    .object({
      text: z.string(),
      at: z.number(),
      stopped: z.literal(true).optional(),
      failed: z.literal(true).optional(),
    })
    .nullable(),
  /** The section the Bot is filed under, when that section is on the list. */
  sectionId: z.string().nullable(),
  /** False when the Bot's Hermes connection failed on the last read. */
  reachable: z.boolean(),
});
export type RosterBot = z.infer<typeof rosterBotSchema>;

export const sectionNameSchema = z.string().trim().min(1).max(40);

/** A named group of Bots on the roster. */
export const sectionSchema = z.object({ id: sectionIdSchema, name: z.string() });
export type Section = z.infer<typeof sectionSchema>;

export const rosterSchema = z.object({
  companyId: z.uuid().optional(),
  /** `loading` until Hermes first answers; `unreachable` while it does not (the last Bots stay). */
  status: z.enum(["loading", "ready", "unreachable"]),
  bots: z.array(rosterBotSchema),
  /** Sections in the order they were made; each person orders them in their appearance. */
  sections: z.array(sectionSchema),
  /** False when this Hermes does not take section changes. */
  canSort: z.boolean(),
});
export type Roster = z.infer<typeof rosterSchema>;

/**
 * A Bot as the server follows it for everyone. `live` and `last` are its Bot Chat's; `people` holds
 * the main conversations of the people whose chat with the Bot is a session of their own.
 */
export const sharedRosterBotSchema = rosterBotSchema.extend({
  people: z.array(
    z.object({
      session: topicIdSchema,
      live: rosterLiveSchema,
      last: rosterBotSchema.shape.last,
      /** The server follows its events, because someone has it open or it runs. */
      followed: z.boolean(),
    }),
  ),
});
export type SharedRosterBot = z.infer<typeof sharedRosterBotSchema>;
export type SharedRoster = Omit<Roster, "bots"> & { bots: SharedRosterBot[] };

/** The roster as one person sees it: the Bots visible to them, with what they may do on each. */
export const callerRosterSchema = rosterSchema.extend({
  bots: z.array(
    rosterBotSchema.extend({
      can: botRightsSchema,
      /** When the Bot goes on by itself (ms) with a reply to this person that a usage limit stopped. */
      carriesOnAt: z.number().optional(),
    }),
  ),
  /** The Bot this person chose for their home; null while none is chosen or the choice is gone. */
  primaryId: botIdSchema.nullable(),
  /** Whether this person may make Bots. */
  canMake: z.boolean(),
  /** Whether this person is an owner, who copies, removes and signs in every Bot. */
  owner: z.boolean(),
});
export type CallerRoster = z.infer<typeof callerRosterSchema>;
export type CallerRosterBot = CallerRoster["bots"][number];

export const rosterSearchInputSchema = z.object({
  query: z.string().trim().min(2).max(200),
  /** Only the person's own words, or only the Bots'. */
  by: z.enum(["me", "bots"]).optional(),
  /** Only this Bot's chats. */
  botId: botIdSchema.optional(),
  /** When a message was written (ms): from `after`, up to but without `before`. */
  after: z.number().int().min(0).optional(),
  before: z.number().int().min(0).optional(),
});
export type RosterSearchInput = z.infer<typeof rosterSearchInputSchema>;

/** A piece of a matched passage; `match` pieces are the words searched for. */
export const snippetPartSchema = z.object({ text: z.string(), match: z.boolean() });
export type SnippetPart = z.infer<typeof snippetPartSchema>;

/** A passage of a Bot's Bot Chat or topic that matched a search. */
export const chatMatchSchema = z.object({
  botId: botIdSchema,
  /** The topic it is in (its title null until the first exchange names it), or null for the Bot Chat. */
  topic: z.object({ id: topicIdSchema, title: z.string().nullable() }).nullable(),
  /** Who wrote it: the person, the Bot, or unknown. */
  from: z.enum(["you", "bot", "unknown"]),
  parts: z.array(snippetPartSchema),
  /** When it was written (ms), when Hermes says. */
  at: z.number().nullable(),
});
export type ChatMatch = z.infer<typeof chatMatchSchema>;

/** A topic whose title has the searched words. */
export const topicMatchSchema = z.object({
  botId: botIdSchema,
  topic: z.object({
    id: topicIdSchema,
    title: z.string(),
    icon: drawnIconSchema.optional(),
  }),
  archived: z.boolean(),
  /** When it last moved (ms), when Hermes says. */
  at: z.number().nullable(),
});
export type TopicMatch = z.infer<typeof topicMatchSchema>;

/** The most finds of a kind one search answers with; a filter reaches older ones. */
export const ROSTER_SEARCH_MAX = 50;

/** The most passages of one chat a search answers with; Find in chat has the rest. */
export const CHAT_PASSAGES_MAX = 3;

export const rosterSearchSchema = z.object({
  /** The topics found by title, the most recent activity first. */
  topics: z.array(topicMatchSchema).max(ROSTER_SEARCH_MAX),
  /** The passages found, up to three of a chat, the newest first. */
  matches: z.array(chatMatchSchema).max(ROSTER_SEARCH_MAX),
  /** True when some Bots could not be searched. */
  partial: z.boolean(),
});
export type RosterSearch = z.infer<typeof rosterSearchSchema>;

/** What a deleted section held, so the deletion can be undone. */
export const sectionUndoSchema = z.object({
  section: sectionSchema,
  index: z.number().int().min(0).max(1000),
  botIds: z.array(botIdSchema).max(1000),
});
export type SectionUndo = z.infer<typeof sectionUndoSchema>;
