import { sql } from "drizzle-orm";
import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/**
 * A conversation with chosen participants (ADR-029): a Hermes room of several Bots, or a topic of
 * one Bot its opener shares, with people they picked or with everyone who may share that Bot. Hermes
 * knows no participants, so they are here.
 */
export const sharedConversation = sqliteTable("shared_conversation", {
  /** Hermes's room id or the topic's stored session id. */
  id: text("id").primaryKey(),
  kind: text("kind", { enum: ["group", "topic"] }).notNull(),
  createdBy: text("created_by").notNull(),
  /** A topic everyone who holds `share` on its Bot reads, whoever is given it later included. */
  everyone: integer("everyone", { mode: "boolean" }).default(false).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).default(now).notNull(),
});

/**
 * The Bots in it, and those a group no longer has. Losing `share` on any of them ends a person's
 * part, because what a Bot said stays in the history after it left.
 */
export const sharedConversationBot = sqliteTable(
  "shared_conversation_bot",
  {
    conversation: text("conversation")
      .notNull()
      .references(() => sharedConversation.id, { onDelete: "cascade" }),
    botId: text("bot_id").notNull(),
    /** When it was taken out of the group; null while it is in it. */
    leftAt: integer("left_at", { mode: "timestamp_ms" }),
  },
  (table) => [
    primaryKey({ columns: [table.conversation, table.botId] }),
    index("shared_conversation_bot_idx").on(table.botId),
  ],
);

/**
 * Who takes part. Somebody comes in later only when the host adds them or the topic is open to
 * everyone with its Bot, and then reads what was said before.
 */
export const sharedConversationPerson = sqliteTable(
  "shared_conversation_person",
  {
    conversation: text("conversation")
      .notNull()
      .references(() => sharedConversation.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    /** When they came in later; null for who was there from the start. */
    joinedAt: integer("joined_at", { mode: "timestamp_ms" }),
    /** Who added them; null when they came in with their access to the Bot. */
    addedBy: text("added_by"),
    endedAt: integer("ended_at", { mode: "timestamp_ms" }),
    /** Who ended it; null when it ended with the person's access to a Bot. */
    endedBy: text("ended_by"),
  },
  (table) => [
    primaryKey({ columns: [table.conversation, table.userId] }),
    index("shared_conversation_person_idx").on(table.userId),
  ],
);

/** Who wrote a room message: Hermes names every person's message only as the user's. */
export const groupMessage = sqliteTable(
  "group_message",
  {
    conversation: text("conversation")
      .notNull()
      .references(() => sharedConversation.id, { onDelete: "cascade" }),
    /** The id the message has in Hermes's room log. */
    eventId: text("event_id").notNull(),
    userId: text("user_id").notNull(),
    /** Their name then, which labels the message for the Bots in Hermes's log. */
    name: text("name").notNull(),
    /** The people it named, each with their name then. */
    people: text("people", { mode: "json" }).$type<NamedPerson[]>(),
    /** What the server put before the words for the Bots: lines that had asked none of them. */
    before: text("before"),
  },
  (table) => [primaryKey({ columns: [table.conversation, table.eventId] })],
);

/** A person a message named, by the name it was written with. */
export interface NamedPerson {
  id: string;
  name: string;
}

/**
 * What a group's conversation holds beside Hermes's log: a message that asked no Bot, which a room
 * cannot take, one said into a Bot's running turn, and who stopped, skipped or quieted a Bot.
 */
export const groupLine = sqliteTable(
  "group_line",
  {
    conversation: text("conversation")
      .notNull()
      .references(() => sharedConversation.id, { onDelete: "cascade" }),
    id: text("id").notNull(),
    /** The `seq` of the log's entry it stands after. */
    after: integer("after").notNull(),
    kind: text("kind", {
      enum: ["said", "stopped", "skipped", "quieted", "unquieted"],
    }).notNull(),
    userId: text("user_id").notNull(),
    /** Their name then. */
    name: text("name").notNull(),
    /** The Bot it is about, or whose turn a message joined. */
    botId: text("bot_id"),
    /** The message, or on `stopped` what the Bot had written so far. */
    text: text("text").default("").notNull(),
    people: text("people", { mode: "json" }).$type<NamedPerson[]>(),
    /** False while the group's Bots were not handed the message. */
    told: integer("told", { mode: "boolean" }).default(true).notNull(),
    at: integer("at", { mode: "timestamp_ms" }).default(now).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.conversation, table.id] }),
    index("group_line_after_idx").on(table.conversation, table.after),
  ],
);

/**
 * What keeps one Bot of a group from its turns: the one running (`stop`), the next (`skip`), or each
 * until somebody names it (`quiet`). The server writes them to a file its plugin reads.
 */
export const groupHold = sqliteTable(
  "group_hold",
  {
    conversation: text("conversation")
      .notNull()
      .references(() => sharedConversation.id, { onDelete: "cascade" }),
    botId: text("bot_id").notNull(),
    kind: text("kind", { enum: ["quiet", "skip", "stop"] }).notNull(),
    /** The Hermes profile behind the Bot's seat, by which the plugin knows itself. */
    profile: text("profile").notNull(),
    userId: text("user_id").notNull(),
    name: text("name").notNull(),
    /** The `seq` of the log's newest entry then. */
    after: integer("after").notNull(),
    at: integer("at", { mode: "timestamp_ms" }).default(now).notNull(),
  },
  (table) => [primaryKey({ columns: [table.conversation, table.botId, table.kind] })],
);
