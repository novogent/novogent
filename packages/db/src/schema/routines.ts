import { sql } from "drizzle-orm";
import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { user } from "./auth";

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/**
 * How a routine that keeps its results out of its Bot's turns shows them: as a card in the Bot's
 * chat (`card`) or only in the list of runs (`list`). A routine that hands its results to the Bot
 * for its review says so in Hermes (its delivery names the Bot Chat). `reportsTo` is the Bot that
 * checks every result; without one, only what goes wrong goes to the nearest Bot above. A routine
 * without a row has the defaults. `routineId` is the Hermes cron job's id under the Bot's profile.
 */
export const routineSetting = sqliteTable(
  "routine_setting",
  {
    botId: text("bot_id").notNull(),
    routineId: text("routine_id").notNull(),
    result: text("result", { enum: ["card", "list"] }).notNull(),
    reportsTo: text("reports_to"),
    /** The group its results are also posted in, and the end of the newest run looked at for it. */
    groupId: text("group_id"),
    groupSeenAt: integer("group_seen_at", { mode: "timestamp_ms" }),
    /** Why its newest result stayed out of the group: who had left it, or that the group is gone. */
    groupMiss: text("group_miss", { enum: ["person", "bot", "gone"] }),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .default(now)
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [primaryKey({ columns: [table.botId, table.routineId] })],
);

/**
 * How long nobody has read a routine's results, by which it runs less often. It keeps no reading:
 * those are `routine_opening` rows, and one after `since` starts the count over.
 */
export const routineRhythm = sqliteTable(
  "routine_rhythm",
  {
    botId: text("bot_id").notNull(),
    routineId: text("routine_id").notNull(),
    /** The end of the newest run that was counted, or that was there when the count began. */
    runAt: integer("run_at", { mode: "timestamp_ms" }).notNull(),
    /** Results nobody has read, and when the oldest of them came. */
    unread: integer("unread").notNull().default(0),
    since: integer("since", { mode: "timestamp_ms" }),
    /** Times still to leave out before the next run, and how many were left out since. */
    toSkip: integer("to_skip").notNull().default(0),
    skipped: integer("skipped").notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.botId, table.routineId] })],
);

/**
 * Where the check of a routine's newest runs stands (ADR-024). `open`: its reviewer has a card;
 * `following`: it was corrected and the next run judges that; `left`: a person has it, or it was
 * accepted as it is, so nothing is handed out until a run goes well; `clear`: nothing is open.
 */
export const routineReport = sqliteTable(
  "routine_report",
  {
    botId: text("bot_id").notNull(),
    routineId: text("routine_id").notNull(),
    status: text("status", { enum: ["clear", "open", "following", "left"] })
      .notNull()
      .default("clear"),
    /** The newest run that was looked at. */
    seenAt: integer("seen_at", { mode: "timestamp_ms" }).notNull(),
    kind: text("kind", { enum: ["failed", "missing", "empty", "result"] }),
    reviewer: text("reviewer"),
    cardId: text("card_id"),
    openedAt: integer("opened_at", { mode: "timestamp_ms" }),
    verdict: text("verdict", { enum: ["accept", "correct", "rerun", "hand_over", "escalate"] }),
    note: text("note"),
    /** Corrections since the last run that went well. */
    corrections: integer("corrections").notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.botId, table.routineId] })],
);

/**
 * The person who last chose or was shown the secret a routine's webhook is called with. They can
 * start the routine from outside whatever becomes of their access, so an owner who is made a member
 * again leaves these to be given a new secret. The secret itself stays in Hermes.
 */
export const routineHookSecret = sqliteTable(
  "routine_hook_secret",
  {
    botId: text("bot_id").notNull(),
    routineId: text("routine_id").notNull(),
    knownBy: text("known_by")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.botId, table.routineId] }),
    index("routine_hook_secret_known_by_idx").on(table.knownBy),
  ],
);

/** One receiving Bot per external account. The provider credentials stay in Hermes. */
export const channelOwner = sqliteTable("channel_owner", {
  digest: text("digest").primaryKey(),
  botId: text("bot_id").notNull(),
  platform: text("platform").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).default(now).notNull(),
});
