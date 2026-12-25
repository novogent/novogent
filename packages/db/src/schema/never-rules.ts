import { sql } from "drizzle-orm";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/** What a rule forbids: any message, anything that deletes, or one named tool of a connection. */
export const NEVER_WHAT = ["send", "remove", "tool"] as const;

/** Whom it forbids it to: everybody, the addresses named, or everybody but them. */
export const NEVER_TO = ["anyone", "these", "others"] as const;

/**
 * One thing Bots never do, whatever they read or decide (ADR-024). Novogent's Hermes plugin refuses
 * the calls (hermes-plugin/never.py). A Bot may add a rule and only a person takes one away.
 */
export const neverRule = sqliteTable("never_rule", {
  id: text("id").primaryKey(),
  /** The company IDs of the Bots it is for; null for every Bot, later ones included. */
  bots: text("bots", { mode: "json" }).$type<string[]>(),
  what: text("what", { enum: NEVER_WHAT }).notNull(),
  /** The connection as Hermes names it; null for every one. */
  connection: text("connection"),
  /** The tool as its service names it, for `tool`. */
  tool: text("tool"),
  to: text("recipients", { enum: NEVER_TO }).notNull(),
  /** Mail addresses, mail domains and phone numbers, as `cleanAddress` writes them. */
  addresses: text("addresses", { mode: "json" }).$type<string[]>().notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).default(now).notNull(),
  createdBy: text("created_by"),
});
