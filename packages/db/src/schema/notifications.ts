import { sql } from "drizzle-orm";
import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { session, user } from "./auth";

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;
const updatedAt = () =>
  integer("updated_at", { mode: "timestamp_ms" })
    .default(now)
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull();

/** How much a person hears from a Bot: everything, only what needs them, or nothing. */
const LEVELS = ["all", "needs", "off"] as const;

/**
 * A device that receives a person's notifications. `transport` says how they reach it: `web-push`
 * (a browser or the installed web app, through its maker's push service; `endpoint` is the push
 * address and `p256dh`/`auth` the browser's keys). A later transport (the native apps' push
 * service) adds its own value and leaves the keys empty. The registration ID survives refreshes
 * in one session and changes on reassignment so an old notification loses its destination.
 */
export const notificationDevice = sqliteTable(
  "notification_device",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /**
     * The sign-in it signed up with. Closing that device, or signing out there, ends the sign-in
     * and with it the notifications; the browser's next sign-in signs it up again.
     */
    sessionId: text("session_id")
      .notNull()
      .references(() => session.id, { onDelete: "cascade" }),
    transport: text("transport", { enum: ["web-push"] }).notNull(),
    endpoint: text("endpoint").notNull().unique(),
    p256dh: text("p256dh"),
    auth: text("auth"),
    /** The language its notes are written in: the app's on that device, as `packages/i18n` codes it. */
    language: text("language").notNull(),
    /** What the person sees for it in Settings, such as "Chrome on Android". */
    label: text("label").notNull(),
    /** False when the person turned this device off; it stays signed up for when they turn it on. */
    enabled: integer("enabled", { mode: "boolean" }).default(true).notNull(),
    /**
     * Null while the device follows the person's Bot choices; else the device has its own, and this
     * is the level of every Bot without a `notification_device_bot` row.
     */
    botDefault: text("bot_default", { enum: LEVELS }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).default(now).notNull(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("notification_device_userId_idx").on(table.userId),
    index("notification_device_sessionId_idx").on(table.sessionId),
  ],
);

/** A person's notification choices that hold on every device. A missing row means the defaults. */
export const notificationSetting = sqliteTable("notification_setting", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  /** Notes say only who they are from, never what a Bot wrote or asks. */
  hideContent: integer("hide_content", { mode: "boolean" }).default(false).notNull(),
  /** The level of every Bot the person did not choose for, a Bot made later included. */
  botDefault: text("bot_default", { enum: LEVELS }).default("all").notNull(),
  /**
   * Quiet hours as minutes after midnight, on the clock of the zone the person reads in
   * (`user_appearance`); notes arrive without sound between them.
   */
  quietStart: integer("quiet_start"),
  quietEnd: integer("quiet_end"),
  /** Whether Bots may call at all; the reasons below count only while this is on. */
  calls: integer("calls", { mode: "boolean" }).default(false).notNull(),
  /** The person asked the Bot to call them. */
  callAsked: integer("call_asked", { mode: "boolean" }).default(true).notNull(),
  /** A Bot waits for the person, once `callWaitMinutes` passed without an answer. */
  callWaiting: integer("call_waiting", { mode: "boolean" }).default(true).notNull(),
  callWaitMinutes: integer("call_wait_minutes").default(5).notNull(),
  /** A reply failed, a routine started failing or a budget stopped a Bot. */
  callStopped: integer("call_stopped", { mode: "boolean" }).default(false).notNull(),
  /** A Bot chosen in `notification_call_bot.own` calls on its own judgment. */
  callOwn: integer("call_own", { mode: "boolean" }).default(false).notNull(),
  /** Those calls ring in quiet hours too; no other call ever does. */
  callOwnQuiet: integer("call_own_quiet", { mode: "boolean" }).default(false).notNull(),
  updatedAt: updatedAt(),
});

/**
 * What one Bot may do about calling the person. A Bot without a row may call for the reasons the
 * person switched on, and never on its own judgment.
 */
export const notificationCallBot = sqliteTable(
  "notification_call_bot",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    botId: text("bot_id").notNull(),
    may: integer("may", { mode: "boolean" }).default(true).notNull(),
    /** Its word that the person asked for a call counts; off once they said that they had not. */
    asked: integer("asked", { mode: "boolean" }).default(true).notNull(),
    /** The person chose it for calls on its own judgment. */
    own: integer("own", { mode: "boolean" }).default(false).notNull(),
    updatedAt: updatedAt(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.botId] })],
);

/**
 * Each matter a Bot tried to call about on its own judgment, so a restart neither resets the day's
 * limit nor lets one matter ring or leave a note twice.
 */
export const notificationOwnCall = sqliteTable(
  "notification_own_call",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    botId: text("bot_id").notNull(),
    /** The Bot's own short name for the matter. */
    matter: text("matter").notNull(),
    /** The day it rang, `YYYY-MM-DD` on the person's clock; null when a setting or limit held it. */
    rangOn: text("rang_on"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).default(now).notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.botId, table.matter] })],
);

/**
 * How much a person hears from one Bot: `all`, only what `needs` them (questions, decisions,
 * takeovers, budget stops, failing routines) or nothing (`off`). A Bot without a row tells at the
 * person's `notification_setting.bot_default`; `botId` is the Bot's company ID.
 */
export const notificationBot = sqliteTable(
  "notification_bot",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    botId: text("bot_id").notNull(),
    level: text("level", { enum: LEVELS }).notNull(),
    updatedAt: updatedAt(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.botId] })],
);

/**
 * How much one device hears from one Bot, on a device with its own Bot choices
 * (`notification_device.bot_default` set); the person's `notification_bot` rows do not reach it.
 */
export const notificationDeviceBot = sqliteTable(
  "notification_device_bot",
  {
    deviceId: text("device_id")
      .notNull()
      .references(() => notificationDevice.id, { onDelete: "cascade" }),
    botId: text("bot_id").notNull(),
    level: text("level", { enum: LEVELS }).notNull(),
    updatedAt: updatedAt(),
  },
  (table) => [primaryKey({ columns: [table.deviceId, table.botId] })],
);

/**
 * A phone that shows the progress of long work on its lock screen. The app says so itself, because
 * only a build that can draw it may be sent it; its row goes with the device.
 */
export const notificationProgress = sqliteTable("notification_progress", {
  deviceId: text("device_id")
    .primaryKey()
    .references(() => notificationDevice.id, { onDelete: "cascade" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).default(now).notNull(),
});

/**
 * A routine a person muted: its results stop reaching their devices, while a run that fails still
 * does. `routineId` is the Hermes cron job's id under the Bot's profile.
 */
export const notificationRoutine = sqliteTable(
  "notification_routine",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    botId: text("bot_id").notNull(),
    routineId: text("routine_id").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).default(now).notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.botId, table.routineId] })],
);

/**
 * The installation's own push key pair (VAPID, P-256, base64url), made once on first use. Push
 * services accept only pushes signed with the key a browser subscribed for, so replacing it
 * silences every signed-up browser until it signs up again.
 */
export const pushKey = sqliteTable("push_key", {
  id: text("id").primaryKey(),
  publicKey: text("public_key").notNull(),
  privateKey: text("private_key").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).default(now).notNull(),
});
