import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { user } from "./auth";

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/** Whom a working rule is for: everyone's work, one team's, one Bot's, or one person's own. */
export const RULE_SCOPES = ["company", "team", "bot", "person"] as const;

/** What a rule says. With `readWhen` it is a guide a Bot opens for that work; without, always told. */
export interface RuleText {
  title: string;
  readWhen: string | null;
  text: string;
  /** Nothing narrower loosens it; whoever answers for the scope writes one. Never a person's own. */
  binding: boolean;
}

/**
 * How people want Bots to work (ADR-030). A change applies at once; one that an owner or a team's
 * lead has to see keeps the text they saw last in `seen`, which goes on applying to their own work.
 */
export const workRule = sqliteTable(
  "work_rule",
  {
    id: text("id").primaryKey(),
    scope: text("scope", { enum: RULE_SCOPES }).notNull(),
    /** The lead of the team it is for, by member key; null for the other scopes. */
    team: text("team"),
    /** The Bot it is for, by company ID; null for the other scopes. */
    botId: text("bot_id"),
    /** The person it belongs to, whose account takes it along; null for the other scopes. */
    userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
    /** What applies now; null once removed while the removal still waits to be seen. */
    current: text("current", { mode: "json" }).$type<RuleText>(),
    /** While it waits, what whoever has to see it saw last; null when that was no rule. */
    seen: text("seen", { mode: "json" }).$type<RuleText>(),
    /** Who has to see the change: `owner`, or the user id of the team's lead; null when nobody. */
    waitsFor: text("waits_for"),
    updatedBy: text("updated_by").references(() => user.id, { onDelete: "set null" }),
    /** The Bot that wrote it for them, by company ID. */
    viaBot: text("via_bot"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).default(now).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).default(now).notNull(),
  },
  (table) => [
    index("work_rule_scope_idx").on(table.scope, table.team),
    index("work_rule_user_idx").on(table.userId),
    index("work_rule_bot_idx").on(table.botId),
  ],
);
