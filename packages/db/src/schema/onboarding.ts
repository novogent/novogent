import { sql } from "drizzle-orm";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

const PURPOSES = ["personal", "study", "freelance", "company", "custom"] as const;

/** How each step the owner finished or skipped ended; a step without an entry is open. */
export type SettledSteps = Partial<
  Record<"preferences" | "firstWork" | "team" | "memory" | "safety", "done" | "skipped">
>;

/**
 * How far the owner's setup with the main Bot has come, one row with the id `company`; a missing row
 * is a workspace that never started one. It holds only what nothing else says: what the owner chose,
 * finished or skipped. Whether there is a team or a backup is read where that is kept. It has no
 * audit entry: a step is opened again and the setup started again the same way they ended.
 */
export const onboarding = sqliteTable("onboarding", {
  id: text("id").primaryKey(),
  /** The main Bot that leads it, by company ID. */
  botId: text("bot_id").notNull(),
  /** What the owner uses the workspace for; null when they skipped the question. */
  purpose: text("purpose", { enum: PURPOSES }),
  settled: text("settled", { mode: "json" }).$type<SettledSteps>().notNull(),
  startedAt: integer("started_at", { mode: "timestamp_ms" }).default(now).notNull(),
  /** `done`: every step was settled; `closed`: the owner ended it before that. Null while it runs. */
  ended: text("ended", { enum: ["done", "closed"] }),
  endedAt: integer("ended_at", { mode: "timestamp_ms" }),
  updatedBy: text("updated_by"),
});
