import { z } from "zod";

import { botIdSchema } from "./bots.ts";
import { chatEventSchema, historyItemSchema, type Ask } from "./chat.ts";
import { GROUP_ID_PATTERN } from "./group-id.ts";
import { audienceSchema, pickedPeopleSchema } from "./shared.ts";

/** A group holds 2 to 6 Bots, which can change while none of them works; its people only leave. */
export const GROUP_MIN_MEMBERS = 2;
export const GROUP_MAX_MEMBERS = 6;
export const GROUP_NAME_MAX = 40;
export const GROUP_PURPOSE_MAX = 500;
/** Characters of one message; the server also holds Hermes's limit of 64 KiB. */
export const GROUP_TEXT_MAX = 60_000;
/** The messages a Bot that joins is given to read; what came before them it never sees. */
export const GROUP_NEWCOMER_READS = 24;

/** A group's id: Hermes's room identifier, which Novogent mints as `g-…` for the groups it makes. */
export const groupIdSchema = z.string().regex(GROUP_ID_PATTERN, "A group id is a room identifier");

/** One Bot in a group: who it is, and the handle the group's messages mention it by. */
export const groupMemberSchema = z.object({
  botId: botIdSchema,
  handle: z.string(),
  /** Its name when it joined; screens prefer the Bot's name now. */
  name: z.string(),
  /** On another computer: a group with it takes no files, and it cannot be taken out. */
  elsewhere: z.literal(true).optional(),
});
export type GroupMember = z.infer<typeof groupMemberSchema>;

/** A file of a group's message, given back as it is by whoever sends it; read with `groups.file`. */
export const groupFileSchema = z.object({
  id: z.string().regex(/^att_[0-9a-f]{32}$/),
  kind: z.enum(["image", "pdf", "file"]),
  name: z.string().min(1).max(255),
  size: z.number().int().nonnegative(),
  mime: z.string().min(1).max(127),
});
export type GroupFile = z.infer<typeof groupFileSchema>;

/** A person a message names, by the name it is written with after the "@". */
export const namedPersonSchema = z.object({
  id: z.string().min(1).max(200),
  name: z.string().min(1).max(120),
});
export type NamedPerson = z.infer<typeof namedPersonSchema>;

/** Who a group is: its name, its members in their order, and when it was made (ms). */
export const groupInfoSchema = z.object({
  id: groupIdSchema,
  name: z.string(),
  members: z.array(groupMemberSchema),
  createdAt: z.number(),
  /** Who reads it; absent for a group nobody recorded, which only its one reader opens. */
  audience: audienceSchema.optional(),
});
export type GroupInfo = z.infer<typeof groupInfoSchema>;

/**
 * One thing in a group's conversation, in the order it happened. `said` is the person's message, or
 * a routine's post; `reply` is a member's message with the steps it took for it; `note` is what the
 * group itself says (stopped, paused at its limit, a member who could not answer, a new name, who a
 * message was handed to, other Bots in it, a Continue used, a member who had nothing to add, the
 * end of a round, a member a person stopped, skipped, quieted or let speak again). `seq` orders
 * everything, and `at` what shares one.
 */
export const groupItemSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("said"),
    id: z.string(),
    seq: z.number(),
    at: z.number(),
    /** `routine`: a scheduled post, named after its routine. */
    from: z.discriminatedUnion("kind", [
      /** `id` is null in a group only one person ever read, whose messages are all theirs. */
      z.object({ kind: z.literal("person"), id: z.string().nullable(), name: z.string() }),
      z.object({ kind: z.literal("routine"), name: z.string() }),
    ]),
    /** Empty when the message is only files. */
    text: z.string(),
    files: z.array(groupFileSchema).optional(),
    /** The people it names. */
    people: z.array(namedPersonSchema).optional(),
    /** It asked no Bot; the Bots read it with the next message that does. */
    unasked: z.literal(true).optional(),
    /** The Bot whose running turn it was said into. */
    joined: botIdSchema.optional(),
  }),
  z.object({
    kind: z.literal("reply"),
    id: z.string(),
    seq: z.number(),
    at: z.number(),
    botId: botIdSchema,
    text: z.string(),
    /** The message of the person this round answers, so a paused round can be continued. */
    discussion: z.string().nullable(),
    /** The steps the member took for this reply, as its own chat stores them (steps only). */
    steps: z.array(historyItemSchema),
  }),
  z.object({
    kind: z.literal("note"),
    id: z.string(),
    seq: z.number(),
    at: z.number(),
    note: z.enum([
      "stopped",
      "paused",
      "continued",
      "failed",
      "unavailable",
      "renamed",
      "assigned",
      "members",
      "passed",
      "ended",
      "memberStopped",
      "memberSkipped",
      "quieted",
      "unquieted",
    ]),
    /** The member the note is about; on `assigned`, the lead who handed the message on. */
    botId: botIdSchema.optional(),
    /** Who took the message on, or on `members` the Bots that joined. */
    botIds: z.array(botIdSchema).optional(),
    /** On `members`, the Bots taken out. */
    leftIds: z.array(botIdSchema).optional(),
    name: z.string().optional(),
    /** What went wrong, in Hermes's words (a failed turn); data, never shown as markup. */
    detail: z.string().optional(),
    discussion: z.string().optional(),
    /** The person who stopped, skipped or quieted the member, or let it speak again. */
    by: z.object({ id: z.string(), name: z.string() }).optional(),
    /** On `memberStopped`, what the member had written so far, in Markdown. */
    text: z.string().optional(),
  }),
]);
export type GroupItem = z.infer<typeof groupItemSchema>;

/** Who answers a message that names nobody: everyone, a lead who hands it on, or picked per message. */
export const groupAnswersSchema = z.enum(["everyone", "lead", "auto"]);
export type GroupAnswers = z.infer<typeof groupAnswersSchema>;

export const groupSettingsSchema = z.object({
  purpose: z.string(),
  notes: z.string(),
  answers: groupAnswersSchema,
  lead: botIdSchema.nullable(),
});
export type GroupSettings = z.infer<typeof groupSettingsSchema>;

/** What keeps a member from its turns: the one running, its next one, or each until it is named. */
export const groupHoldSchema = z.enum(["stop", "skip", "quiet"]);
export type GroupHold = z.infer<typeof groupHoldSchema>;

/** A step of a member that waits for the OK of anyone who takes part in the group. */
export const groupApprovalSchema = z.object({
  id: z.string(),
  botId: botIdSchema,
  command: z.string().optional(),
  description: z.string().optional(),
});
export type GroupApproval = z.infer<typeof groupApprovalSchema>;

/** The approval as every screen and note asks it: allowed this once, or not. */
export const groupAsk = ({ id, command, description }: GroupApproval): Ask => ({
  kind: "approval",
  id,
  choices: ["once", "deny"],
  target: "command",
  ...(command ? { command } : {}),
  ...(description ? { description } : {}),
});

/** What the group is doing now, as Hermes runs it. */
export const groupStatusSchema = z.object({
  working: z.boolean(),
  /** Members whose turn is queued or running, in Hermes's order. */
  activity: z.array(
    z.object({
      botId: botIdSchema,
      state: z.enum(["queued", "running", "stopping"]),
      /** The tool it runs now, when Hermes reports one. */
      tool: z.string().optional(),
      since: z.number().optional(),
    }),
  ),
  /** Members a person holds back, and who did. */
  holds: z
    .array(z.object({ botId: botIdSchema, hold: groupHoldSchema, by: z.string() }))
    .optional(),
  /** Steps a member waits for the person to allow; answered with `groups.approve`. */
  approvals: z.array(groupApprovalSchema),
  /** Turns that ended without an answer and can be tried again with `groups.retry`. */
  retries: z.array(z.object({ id: z.string(), botId: botIdSchema.nullable() })),
  /** Something keeps the group from going on until it is retried. */
  blocked: z.boolean(),
  /** Why Hermes could not start the group's turns, in its words. */
  problem: z.string().nullable(),
  /** How many times one round may be continued past its limit. */
  maxContinues: z.number(),
  settings: groupSettingsSchema,
});
export type GroupStatus = z.infer<typeof groupStatusSchema>;

/** One group as the roster and the lists show it. */
export const groupSchema = groupInfoSchema.extend({
  /** When the group last moved (ms): something said, or the group made. */
  at: z.number(),
  /** Grows with every entry of the group's log; a device compares it with what it saw. */
  seq: z.number(),
  working: z.boolean(),
  /** A member waits for the person (an approval). */
  waiting: z.boolean(),
  /** What its members wait for; absent when nothing does. */
  approvals: z.array(groupApprovalSchema).optional(),
  /** The newest things said, oldest first, for the group's last line. */
  recent: z.array(groupItemSchema),
  /** One of its Bots was removed: nobody opens it, and its host or an owner may only delete it. */
  closed: z.literal(true).optional(),
});
export type Group = z.infer<typeof groupSchema>;

/** The groups, whenever they change. `unavailable`: this Hermes cannot run group chats. */
export const groupsEventSchema = z.object({
  status: z.enum(["ready", "unavailable", "unreachable"]),
  groups: z.array(groupSchema),
});
export type GroupsEvent = z.infer<typeof groupsEventSchema>;

/** A page of a group's conversation, oldest first; `before` reads the page before it. */
export const groupHistorySchema = z.object({
  group: groupInfoSchema,
  items: z.array(groupItemSchema),
  before: z.number().nullable(),
});
export type GroupHistory = z.infer<typeof groupHistorySchema>;

/** Live events of one group. A new subscriber first receives its identity, its status and the turns running. */
export const groupEventSchema = z.discriminatedUnion("type", [
  /**
   * Opens every stream, before the state as it stands: the members whose turn runs. A client that
   * reconnects drops what it showed live of the others; their replies are in the conversation.
   */
  z.object({ type: z.literal("sync"), running: z.array(botIdSchema) }),
  z.object({ type: z.literal("group"), group: groupInfoSchema }),
  z.object({ type: z.literal("items"), items: z.array(groupItemSchema) }),
  /** The steps of a reply, read from its member's own copy after the reply landed. */
  z.object({ type: z.literal("steps"), id: z.string(), steps: z.array(historyItemSchema) }),
  z.object({ type: z.literal("status"), status: groupStatusSchema }),
  /** A member's turn as it happens: its text, thinking and steps. */
  z.object({ type: z.literal("member"), botId: botIdSchema, event: chatEventSchema }),
  /** The group was deleted. */
  z.object({ type: z.literal("gone") }),
]);
export type GroupEvent = z.infer<typeof groupEventSchema>;

export const newGroupSchema = z.object({
  name: z.string().trim().max(GROUP_NAME_MAX),
  botIds: z.array(botIdSchema).min(GROUP_MIN_MEMBERS).max(GROUP_MAX_MEMBERS),
  /** The people who take part besides whoever makes it. */
  people: pickedPeopleSchema.default([]),
});

/**
 * A group's notes: one Markdown text its people and Bots keep, which every member reads at each
 * turn. `version` names the text a change was written on.
 */
export const groupNotesSchema = z.object({
  text: z.string(),
  version: z.string(),
  /** What the text takes of `max`, in bytes. */
  size: z.number(),
  max: z.number(),
  /** The last change; null while nobody changed them in Novogent. */
  change: z
    .object({
      kind: z.enum(["person", "bot", "system"]),
      id: z.string().nullable(),
      /** A person's name; null for a Bot, or once the account is gone. */
      name: z.string().nullable(),
      at: z.number(),
      /** It put the text back to what it was before. */
      undid: z.boolean(),
    })
    .nullable(),
});
export type GroupNotes = z.infer<typeof groupNotesSchema>;

/** A client's id for one message, so sending it again after a dropped answer never posts it twice. */
export const groupMessageIdSchema = z.string().regex(/^[A-Za-z0-9_-]{8,64}$/);
