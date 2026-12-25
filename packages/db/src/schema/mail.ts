import { sql } from "drizzle-orm";
import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

import { user } from "./auth";

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/** Why a Bot's mailbox could not be read the last time; the column is null while it can. */
export const MAIL_TROUBLES = ["signIn", "unreachable", "channel", "missing"] as const;

/**
 * The address a person forwards mail to so that a Bot works on it (ADR-029). The mailbox's password
 * is in the Bot's own Hermes profile and never here. A restore keeps only the rows the replaced
 * company still has (restored-access.ts in the installer).
 */
export const botMailbox = sqliteTable("bot_mailbox", {
  botId: text("bot_id").primaryKey(),
  /** What people write to: the mailbox itself, a plus form of it or an address forwarded into it. */
  address: text("address").notNull().unique(),
  mailbox: text("mailbox").notNull(),
  /** The name the receiving server signs its sender checks with, found when the mailbox was set up. */
  receiver: text("receiver").notNull(),
  /** The mailbox's numbering and the last mail looked at; null until the first look. */
  uidValidity: integer("uid_validity"),
  lastUid: integer("last_uid"),
  lookedAt: integer("looked_at", { mode: "timestamp_ms" }),
  trouble: text("trouble", { enum: MAIL_TROUBLES }),
  setUpBy: text("set_up_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).default(now).notNull(),
});

/**
 * An address a person writes mail from. It counts as theirs once they opened the link sent to it;
 * until then two people may have asked for the same one. Only a digest of the link's key is kept.
 */
export const personMail = sqliteTable(
  "person_mail",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    address: text("address").notNull(),
    keyDigest: text("key_digest"),
    sentAt: integer("sent_at", { mode: "timestamp_ms" }).default(now).notNull(),
    confirmedAt: integer("confirmed_at", { mode: "timestamp_ms" }),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.address] }),
    uniqueIndex("person_mail_confirmed_idx")
      .on(table.address)
      .where(sql`${table.confirmedAt} is not null`),
    index("person_mail_key_idx").on(table.keyDigest),
  ],
);

/**
 * How far a mail got. `waiting`: its Bot starts it when it may. `working`: the Bot was given it.
 * `sending`: the answer is on its way back. `answered` and `failed` are ends; `kept` started nothing.
 */
export const MAIL_STATES = ["waiting", "working", "sending", "answered", "failed", "kept"] as const;

/**
 * Why a mail started nothing. `unproven`: it bears a person's address and the mail server did not
 * confirm it. `rights`: its writer may not give this Bot work. `many`: more than an hour allows.
 */
export const MAIL_REASONS = [
  "unknown",
  "automated",
  "unproven",
  "rights",
  "large",
  "many",
] as const;

/** Why a mail that was started has no answer in its thread. `unsent`: the answer is in the app. */
export const MAIL_FAILURES = ["read", "work", "unsent"] as const;

/**
 * A mail a Bot's mailbox got, by its head only: the words stay in the mailbox and, once it is work,
 * in the person's chat. `user_id` is the person whose confirmed address it bears.
 */
export const botMail = sqliteTable(
  "bot_mail",
  {
    id: text("id").primaryKey(),
    botId: text("bot_id")
      .notNull()
      .references(() => botMailbox.botId, { onDelete: "cascade" }),
    uidValidity: integer("uid_validity").notNull(),
    uid: integer("uid").notNull(),
    /** The Message-ID, and those of the mails before it in its thread. */
    messageId: text("message_id"),
    thread: text("thread", { mode: "json" }).$type<string[]>().notNull(),
    sender: text("sender").notNull(),
    senderName: text("sender_name"),
    subject: text("subject").notNull(),
    userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
    state: text("state", { enum: MAIL_STATES }).notNull(),
    reason: text("reason", { enum: MAIL_REASONS }),
    failure: text("failure", { enum: MAIL_FAILURES }),
    /** The person's topic with the Bot it is worked on in. */
    topic: text("topic"),
    /** The delivery the Bot got it as; the answer's Message-ID follows from it. */
    delivery: text("delivery"),
    /** What the Bot was given, until its turn is over: asking again must send the same words. */
    given: text("given"),
    /** When the person put away the item that says it started nothing or has no answer. */
    seenAt: integer("seen_at", { mode: "timestamp_ms" }),
    at: integer("at", { mode: "timestamp_ms" }).default(now).notNull(),
  },
  (table) => [
    uniqueIndex("bot_mail_uid_idx").on(table.botId, table.uidValidity, table.uid),
    uniqueIndex("bot_mail_delivery_idx").on(table.delivery),
    index("bot_mail_state_idx").on(table.botId, table.state, table.at),
    index("bot_mail_user_idx").on(table.userId, table.at),
  ],
);
