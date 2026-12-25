import { sql } from "drizzle-orm";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { user } from "./auth";

/** What stopped a reply halfway: the model's usage limit, or Hermes restarting under it. */
export const CARRY_REASONS = ["limit", "restart"] as const;

/**
 * Where a person's turn stands. `working`: the Bot writes it. `waiting`: it stopped and goes on by
 * itself at `due_at`. The others wait for a person: `offered`, a way to go on; `uncertain`, its last
 * step may have reached somebody outside; `gaveUp`, it stopped too many times.
 */
export const CARRY_STATES = ["working", "waiting", "offered", "uncertain", "gaveUp"] as const;

/** A step that may have reached somebody outside, by its tool and what the chat calls it. */
export interface CarryStep {
  tool: string;
  label?: string;
  app?: string;
}

/**
 * The last turn a person started in a chat, from its message until it ended, so one that a limit or
 * a restart cut off can go on. A finished turn leaves no row, and the row holds none of its words.
 */
export const carryOn = sqliteTable("carry_on", {
  /** `<bot>/<topic>`, `<bot>/` for the Bot Chat: a chat has one turn at a time. */
  chat: text("chat").primaryKey(),
  /** Names this turn to the people who end its wait or go on with it. */
  id: text("id").notNull(),
  botId: text("bot_id").notNull(),
  topic: text("topic"),
  /** Whose message it answers; it goes on with this person's rights. */
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  state: text("state", { enum: CARRY_STATES }).default("working").notNull(),
  reason: text("reason", { enum: CARRY_REASONS }),
  /** The times it went on by itself. */
  attempts: integer("attempts").default(0).notNull(),
  /** When the Bot was last seen at work on it. */
  movedAt: integer("moved_at", { mode: "timestamp_ms" })
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
    .notNull(),
  /** When a waiting one goes on, or when the limit of an offered one ends. */
  dueAt: integer("due_at", { mode: "timestamp_ms" }),
  step: text("step", { mode: "json" }).$type<CarryStep>(),
  /** The cut Hermes last reported of it, so a report heard twice counts once. */
  cut: text("cut"),
});
