import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { user } from "./auth";
import { ACTOR_KINDS } from "./company";

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/** What of a template did not arrive, in the words the main Bot reads and can act on. */
export interface StoredInstallProblem {
  /** The part it is about, as the plan names it: `bots.sales`, `routines.leads-due`. */
  part: string;
  message: string;
}

/**
 * A ready-made template brought into this company: a company's plan, a Bot made from a role or a
 * ready view, with the version it came from. `done` names each part already in place, so applying a
 * plan again adds only what is missing and never brings back what a person took away since.
 */
export const templateInstall = sqliteTable(
  "template_install",
  {
    id: text("id").primaryKey(),
    kind: text("kind", { enum: ["company", "role", "view"] }).notNull(),
    template: text("template").notNull(),
    version: text("version").notNull(),
    /** The Bot or the view it made; null for a company's plan. */
    subject: text("subject"),
    done: text("done", { mode: "json" }).$type<string[]>().default([]).notNull(),
    problems: text("problems", { mode: "json" })
      .$type<StoredInstallProblem[]>()
      .default([])
      .notNull(),
    actorKind: text("actor_kind", { enum: ACTOR_KINDS }).notNull(),
    actorId: text("actor_id"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).default(now).notNull(),
    /** When it was last brought in to the end; null for a plan nobody applied yet. */
    appliedAt: integer("applied_at", { mode: "timestamp_ms" }),
  },
  (table) => [index("template_install_kind_idx").on(table.kind, table.createdAt)],
);

/** One file of a shared template, by its path inside a Hermes profile distribution. */
export interface StoredTemplateFile {
  path: string;
  content: string;
}

/** What a shared template carries, by the names the Bot had when it was shared. */
export interface StoredTemplateParts {
  instructions: boolean;
  skills: string[];
  routines: string[];
  /** How many private details of each kind its owner replaced in the copy; left out for none. */
  replaced?: { kind: string; count: number }[];
}

/**
 * A Bot shared as a template by link: the instructions, skills and routines a person chose, copied
 * as a distribution's files when it was shared, so later changes to the Bot never reach the link.
 * Only the SHA-256 of the link's token is kept. Stopping the share keeps the row and closes the
 * link; sharing again makes a new one.
 */
export const templateShare = sqliteTable(
  "template_share",
  {
    id: text("id").primaryKey(),
    tokenHash: text("token_hash").notNull().unique(),
    botId: text("bot_id").notNull(),
    files: text("files", { mode: "json" }).$type<StoredTemplateFile[]>().notNull(),
    parts: text("parts", { mode: "json" }).$type<StoredTemplateParts>().notNull(),
    sharedBy: text("shared_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).default(now).notNull(),
    stoppedAt: integer("stopped_at", { mode: "timestamp_ms" }),
  },
  (table) => [index("template_share_bot_idx").on(table.botId)],
);
