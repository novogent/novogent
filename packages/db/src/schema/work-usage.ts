import { index, integer, primaryKey, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

/** The work a Bot's session was for; `other` is a session no work can be named for. */
export const WORK_KINDS = ["chat", "topic", "routine", "card", "group", "other"] as const;
export type WorkKind = (typeof WORK_KINDS)[number];

/**
 * What one Hermes session of a Bot used, and the work it was for (ADR-024): Hermes counts per
 * session and names no routine or card with it. A run's helpers and continuations have rows of
 * their own under the same `root`. Ids and sums only: names are read where the work lies.
 */
export const workUsage = sqliteTable(
  "work_usage",
  {
    botId: text("bot_id").notNull(),
    sessionId: text("session_id").notNull(),
    kind: text("kind", { enum: WORK_KINDS }).notNull(),
    /**
     * The routine's, card's or group's id in the Bot's own Hermes, `Bot Chat` for the Bot's main
     * chat, and the root session for every other conversation.
     */
    workId: text("work_id").notNull(),
    /** The session the work began in: one run of a routine or a card. */
    root: text("root").notNull(),
    /** A helper the Bot sent did this part. */
    helper: integer("helper", { mode: "boolean" }).notNull(),
    startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull(),
    endedAt: integer("ended_at", { mode: "timestamp_ms" }),
    activeAt: integer("active_at", { mode: "timestamp_ms" }).notNull(),
    /** The model most of the cost went to, else the one most calls went to. */
    model: text("model").notNull(),
    service: text("service").notNull(),
    cost: real("cost").notNull(),
    calls: integer("calls").notNull(),
    inputTokens: integer("input_tokens").notNull(),
    outputTokens: integer("output_tokens").notNull(),
    cacheReadTokens: integer("cache_read_tokens").notNull(),
    /** Text written to the cache; null on a row from before it was read. */
    cacheWriteTokens: integer("cache_write_tokens"),
    reasoningTokens: integer("reasoning_tokens").notNull(),
    /** Some calls ran on a plan that includes them, so they cost nothing. */
    included: integer("included", { mode: "boolean" }).notNull(),
    /** Some calls ran on a model without a known price, so the cost is a lower bound. */
    unpriced: integer("unpriced", { mode: "boolean" }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.botId, table.sessionId] }),
    index("work_usage_work_idx").on(table.kind, table.workId),
    index("work_usage_started_idx").on(table.startedAt),
    index("work_usage_active_idx").on(table.botId, table.activeAt),
  ],
);
