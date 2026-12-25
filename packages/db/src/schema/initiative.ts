import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * What a Bot brings up by itself (ADR-024), one row for each Bot somebody set it for, by company ID.
 * Without a row, and wherever a field is empty, the company's operating policy holds.
 */
export const botInitiative = sqliteTable("bot_initiative", {
  botId: text("bot_id").primaryKey(),
  /** How much it brings up, in the values of the policy's `advice`. */
  advice: text("advice", { enum: ["asked", "matters", "always"] }),
  /** What to raise, what to leave out, how often and in what tone, as whoever manages it wrote it. */
  wishes: text("wishes"),
  /** What the Bot made of the ratings of its cards, which a person may edit. */
  learned: text("learned"),
  /** When it was last written: ratings after it are still to be learned from. */
  learnedAt: integer("learned_at", { mode: "timestamp_ms" }),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});
