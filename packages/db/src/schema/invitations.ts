import { defineRelationsPart, sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { user } from "./auth";

/** What an invitation gives on one Bot: the rights of `bot_access`. */
export interface InvitedBot {
  botId: string;
  rights: { message: boolean; share: boolean; assign: boolean; manage: boolean };
}

/**
 * A link the superadmin creates so that one person can create an account. The link carries the
 * id and a random secret; only the secret's SHA-256 is stored, so the table cannot recreate a
 * usable link. The row is also the record of who created it, who used it and when.
 */
export const invitation = sqliteTable(
  "invitation",
  {
    id: text("id").primaryKey(),
    secretHash: text("secret_hash").notNull(),
    /** A note from the superadmin about whom the link is for. */
    label: text("label"),
    /** The Bots the person may work with once their account exists. */
    bots: text("bots", { mode: "json" }).$type<InvitedBot[]>().notNull().default([]),
    /** Which of those opens first for them; null leaves the choice to the person. */
    primaryBot: text("primary_bot"),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    usedAt: integer("used_at", { mode: "timestamp_ms" }),
    usedBy: text("used_by").references(() => user.id, { onDelete: "set null" }),
    /** The short start a Bot gives whoever used it: `open` until it ends; null when it never began. */
    introduction: text("introduction", { enum: ["open", "done"] }),
    revokedAt: integer("revoked_at", { mode: "timestamp_ms" }),
  },
  (table) => [index("invitation_createdAt_idx").on(table.createdAt)],
);

export const invitationRelations = defineRelationsPart({ invitation, user }, (r) => ({
  invitation: {
    invitee: r.one.user({
      from: r.invitation.usedBy,
      to: r.user.id,
      alias: "invitee",
    }),
  },
}));
