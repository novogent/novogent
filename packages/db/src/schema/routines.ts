import { sql } from "drizzle-orm";
import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/**
 * How a routine that keeps its results out of its Bot's turns shows them: as a card in the Bot's
 * chat (`card`) or only in the list of runs (`list`). A routine that hands its results to the Bot
 * for its review says so in Hermes (its delivery names the Bot Chat) and needs no row; nor does a
 * card routine, the default. `routineId` is the Hermes cron job's id under the Bot's profile.
 */
export const routineSetting = sqliteTable(
  "routine_setting",
  {
    botId: text("bot_id").notNull(),
    routineId: text("routine_id").notNull(),
    result: text("result", { enum: ["card", "list"] }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .default(now)
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [primaryKey({ columns: [table.botId, table.routineId] })],
);

/** One receiving Bot per external account. The provider credentials stay in Hermes. */
export const channelOwner = sqliteTable("channel_owner", {
  digest: text("digest").primaryKey(),
  botId: text("bot_id").notNull(),
  platform: text("platform").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).default(now).notNull(),
});
