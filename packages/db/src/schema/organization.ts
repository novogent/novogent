import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

// The organization (ADR-024): people and Bots in one chart, and the directory of what each Bot
// keeps. A person's name stays in their account and a Bot's title is its Hermes profile's
// description, so a row keeps only what neither holds.

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/**
 * One member of the organization: a person (`person:<user id>`) or a Bot (`bot:<profile>`), with a
 * person's title, the member they report to and, for a Bot, what it keeps for the company. A member
 * without a row reports to nobody. Every change is an audit entry with its undo.
 */
export const orgMember = sqliteTable(
  "org_member",
  {
    id: text("id").primaryKey(),
    /** A person's title; a Bot's is its profile description, so a Bot's row keeps none. */
    title: text("title"),
    reportsTo: text("reports_to"),
    /** What a Bot keeps (records, files, accounts, areas), one per line, so the others ask it. */
    keeps: text("keeps"),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .default(now)
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [index("org_member_reportsTo_idx").on(table.reportsTo)],
);
