import { sql } from "drizzle-orm";
import { check, index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { user } from "./auth";

// Who may work with which Bot (ADR-029). The database is one company's, so a grant never needs to
// name its company; a Bot is named by its company ID, never by its profile.

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/**
 * What one person may do with one Bot. No row means no access, and no right implies another. Every
 * change is an audit entry with its undo.
 */
export const botAccess = sqliteTable(
  "bot_access",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    botId: text("bot_id").notNull(),
    /** Talk with the Bot in a conversation of their own. */
    message: integer("can_message", { mode: "boolean" }).notNull().default(false),
    /** Take part in conversations with the Bot that others also take part in. */
    share: integer("can_share", { mode: "boolean" }).notNull().default(false),
    /** Give the Bot cards, routines and other work. */
    assign: integer("can_assign", { mode: "boolean" }).notNull().default(false),
    /** Change the Bot's ordinary settings. */
    manage: integer("can_manage", { mode: "boolean" }).notNull().default(false),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .default(now)
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.botId] }),
    index("bot_access_bot_idx").on(table.botId),
  ],
);

/**
 * What one person may do in the company beside their Bots. No row means none of it, and an owner
 * needs none. Every change is an audit entry with its undo.
 */
export const personPermission = sqliteTable("person_permission", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  /** Make Bots, whose commands run in a container and never on the server itself. */
  makeBots: integer("can_make_bots", { mode: "boolean" }).notNull().default(false),
  /** Browse and change the working folder, which every Bot writes to. */
  files: integer("can_use_files", { mode: "boolean" }).notNull().default(false),
  /** Read the company's total cost, and set its budget and those of the Bots they see. */
  budget: integer("can_set_budget", { mode: "boolean" }).notNull().default(false),
  /** Invite people, giving no more than they have themselves. */
  invite: integer("can_invite", { mode: "boolean" }).notNull().default(false),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).default(now).notNull(),
});

/**
 * What a Bot may use in the conversations people have with it. No row means nobody ever turned a
 * part off. Every change is an audit entry with its undo.
 */
export const botReach = sqliteTable("bot_reach", {
  botId: text("bot_id").primaryKey(),
  /** Commands, scripts, the browser and the screen. */
  computer: integer("computer", { mode: "boolean" }).notNull(),
  /** The services the Bot is signed in to. */
  accounts: integer("accounts", { mode: "boolean" }).notNull(),
  /** The company's working folder. */
  files: integer("files", { mode: "boolean" }).notNull(),
});

/**
 * The Bot a person's home opens on, their own choice among the Bots they may talk to. It gives no
 * right and is not the company's main Bot.
 */
export const primaryBot = sqliteTable("primary_bot", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  botId: text("bot_id").notNull(),
});

/**
 * The person whose rights a routine or a card runs with: whoever last set what it does. Their
 * access is read when it acts, so a row gives no right. `work` names the routine or card
 * (`access/authority.ts`). A null `userId` keeps that nobody stood behind the change, and an
 * account that is gone stays named, so its work stops instead of reading as never recorded.
 */
export const workAuthority = sqliteTable("work_authority", {
  work: text("work").primaryKey(),
  userId: text("user_id"),
  /** Somebody outside the company may have written the work's words, so it runs without `manage`. */
  outside: integer("outside", { mode: "boolean" }).default(false).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).default(now).notNull(),
});

/**
 * A person an owner lets read what others write to a Bot in messaging apps (ADR-029). It counts
 * only while they hold a right on the Bot and ends with the last one. Owners need no row. Every
 * change is an audit entry with its undo.
 */
export const channelReader = sqliteTable(
  "channel_reader",
  {
    botId: text("bot_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).default(now).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.botId, table.userId] }),
    index("channel_reader_user_idx").on(table.userId),
  ],
);

/**
 * One Bot may write to another. A row is one direction: the way back needs its own. A reporting
 * line gives no link. Every change is an audit entry with its undo.
 */
export const botLink = sqliteTable(
  "bot_link",
  {
    fromBot: text("from_bot").notNull(),
    toBot: text("to_bot").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).default(now).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.fromBot, table.toBot] }),
    index("bot_link_to_idx").on(table.toBot),
    check("bot_link_two_bots", sql`${table.fromBot} <> ${table.toBot}`),
  ],
);
