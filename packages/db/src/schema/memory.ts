import { sql } from "drizzle-orm";
import {
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

import { user } from "./auth";

// The installation's connection to its memory service (ADR-026). Honcho keeps the memory itself;
// these rows say where it is, which workspace-scoped keys the server calls it with, and how the
// company uses it.

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/**
 * The connected Honcho, one row (`id` = "memory"). Without a row, or with `enabled` off, Bots run
 * on Hermes's built-in memory only; the row stays when memory is turned off, so turning it on again
 * finds the same workspaces and linked areas.
 */
export const memoryService = sqliteTable("memory_service", {
  id: text("id").primaryKey(),
  enabled: integer("enabled", { mode: "boolean" }).notNull(),
  url: text("url").notNull(),
  /** How many tokens of recalled facts a turn may be given. */
  recallTokens: integer("recall_tokens").notNull(),
  /**
   * Which teams learn from a Bot's conversations on their own: `off`, `nearest` (the team the Bot
   * leads or reports into) or `every` team it is in. Each one runs the conversation through
   * memory's model once more.
   */
  teamLearning: text("team_learning", { enum: ["off", "nearest", "every"] })
    .default("nearest")
    .notNull(),
  /** The memory Bot's company ID; null until it is made. */
  memoryBot: text("memory_bot"),
  /** Only a provisioning receipt can resume this pending keeper. */
  keeperProfile: text("keeper_profile"),
  connectedBy: text("connected_by").references(() => user.id, { onDelete: "set null" }),
  connectedAt: integer("connected_at", { mode: "timestamp_ms" }).default(now).notNull(),
});

/** Claim each provider event once before a write whose answer can be lost. */
export const memoryReceipt = sqliteTable("memory_receipt", {
  digest: text("digest").primaryKey(),
  applied: integer("applied", { mode: "boolean" }).notNull(),
});

/**
 * A Honcho workspace this installation may use: `company` is shared with other installations,
 * `private` holds this installation's own memory, and a `linked` workspace holds another
 * installation's memory that this one may read (for example the CEO's installation). Each row
 * keeps a workspace-scoped key; the admin key is never stored and no procedure returns a key.
 */
export const memorySpace = sqliteTable(
  "memory_space",
  {
    id: text("id").primaryKey(),
    serviceId: text("service_id")
      .notNull()
      .references(() => memoryService.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["company", "private", "linked"] }).notNull(),
    workspace: text("workspace").notNull(),
    key: text("key").notNull(),
    /** A linked workspace's label; null for the installation's own spaces. */
    label: text("label"),
    addedBy: text("added_by").references(() => user.id, { onDelete: "set null" }),
    addedAt: integer("added_at", { mode: "timestamp_ms" }).default(now).notNull(),
  },
  (table) => [
    index("memory_space_service_kind_idx").on(table.serviceId, table.kind),
    uniqueIndex("memory_space_service_workspace_idx").on(table.serviceId, table.workspace),
  ],
);

/**
 * The models the memory service works with, one row (`id` = "memory-model"), made when the
 * superadmin first opens the memory settings. Honcho is pointed at the server's model route with
 * `key`; the route answers its chat calls with the chat model and its embedding calls with the
 * embedding model, each on a model service Hermes has. A missing model refuses that kind of call.
 */
export const memoryModel = sqliteTable("memory_model", {
  id: text("id").primaryKey(),
  key: text("key").notNull(),
  chatService: text("chat_service"),
  chatModel: text("chat_model"),
  embeddingService: text("embedding_service"),
  embeddingModel: text("embedding_model"),
  changedBy: text("changed_by").references(() => user.id, { onDelete: "set null" }),
  changedAt: integer("changed_at", { mode: "timestamp_ms" }).default(now).notNull(),
});

/**
 * What the memory service's model calls used, summed per local day (`2026-12-09`, as Hermes names
 * days), kind of call, model service and model. `cost` is Hermes's estimate in US dollars.
 */
export const memoryUsage = sqliteTable(
  "memory_usage",
  {
    day: text("day").notNull(),
    kind: text("kind", { enum: ["chat", "embedding"] }).notNull(),
    service: text("service").notNull(),
    model: text("model").notNull(),
    calls: integer("calls").notNull(),
    inputTokens: integer("input_tokens").notNull(),
    outputTokens: integer("output_tokens").notNull(),
    cacheReadTokens: integer("cache_read_tokens").notNull(),
    reasoningTokens: integer("reasoning_tokens").notNull(),
    cost: real("cost").notNull(),
  },
  (table) => [primaryKey({ columns: [table.day, table.kind, table.service, table.model] })],
);
