import { sql } from "drizzle-orm";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { user } from "./auth";

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/**
 * How Novogent looks to one person on every device: theme, text size, language, the language they
 * speak to Bots, the time zone they read times in, the wide frame's list of chats and page rail, the
 * width of the chat's side panel and of its messages, the chats they pinned, whether a working Bot's
 * steps show open, whether the lookout's side notes show beside their chats, whether a finished
 * reply is followed by a suggested next message, and their own order and folds of the roster's
 * sections.
 * A missing row, or a null column, is a choice not made yet. The order and folds name sections by
 * id, `:loose` for the Bots on no section, and the folds `:pinned` for the pinned chats; the
 * sections themselves live in Hermes.
 */
export const userAppearance = sqliteTable("user_appearance", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  theme: text("theme"),
  textSize: text("text_size"),
  language: text("language"),
  speechLanguage: text("speech_language"),
  /** The IANA zone the person chose; null reads in their device's. */
  timeZone: text("time_zone"),
  /** The zone their device last reported, for what the server does by their clock meanwhile. */
  deviceTimeZone: text("device_time_zone"),
  listWidth: integer("list_width"),
  listFolded: integer("list_folded", { mode: "boolean" }).default(false).notNull(),
  railFolded: integer("rail_folded", { mode: "boolean" }).default(false).notNull(),
  columnsHidden: integer("columns_hidden", { mode: "boolean" }).default(false).notNull(),
  chatWidth: text("chat_width"),
  /** Private to this account. The last two menu layouts and their revision change together. */
  menu: text("menu", { mode: "json" }).$type<unknown>(),
  stepsOpen: integer("steps_open", { mode: "boolean" }).default(false).notNull(),
  lookout: integer("lookout", { mode: "boolean" }).default(false).notNull(),
  /** Off by default: each suggestion is a small request the Bot's budget pays. */
  suggestNext: integer("suggest_next", { mode: "boolean" }).default(false).notNull(),
  panelWidth: integer("panel_width"),
  sectionOrder: text("section_order", { mode: "json" }).$type<string[]>(),
  foldedSections: text("folded_sections", { mode: "json" }).$type<string[]>(),
  pinnedChats: text("pinned_chats", { mode: "json" }).$type<string[]>(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .default(now)
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
});
