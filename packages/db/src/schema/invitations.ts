import { defineRelationsPart, sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { user } from "./auth";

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
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    usedAt: integer("used_at", { mode: "timestamp_ms" }),
    usedBy: text("used_by").references(() => user.id, { onDelete: "set null" }),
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
