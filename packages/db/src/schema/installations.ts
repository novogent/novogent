import { defineRelationsPart, sql } from "drizzle-orm";
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/** The verified Hermes identity stays with a home when its network address changes. */
export const hermesInstallation = sqliteTable(
  "hermes_installation",
  {
    id: text("id").primaryKey(),
    identity: text("identity").notNull(),
    primary: integer("is_primary", { mode: "boolean" }).notNull(),
    enrolledAt: integer("enrolled_at", { mode: "timestamp_ms" }).default(now).notNull(),
    revokedAt: integer("revoked_at", { mode: "timestamp_ms" }),
  },
  (t) => [
    uniqueIndex("hermes_installation_identity")
      .on(t.identity)
      .where(sql`${t.revokedAt} is null`),
    uniqueIndex("hermes_installation_primary")
      .on(t.primary)
      .where(sql`${t.primary} = 1 and ${t.revokedAt} is null`),
  ],
);

/**
 * One interval of system-observed ownership. A proven rename closes the old row and opens
 * another under the same Bot ID. Reusing the name starts a different Bot's history.
 */
export const botBinding = sqliteTable(
  "bot_binding",
  {
    id: text("id").primaryKey(),
    botId: text("bot_id").notNull(),
    installationId: text("installation_id")
      .notNull()
      .references(() => hermesInstallation.id),
    profile: text("profile").notNull(),
    proof: text("proof").notNull(),
    main: integer("is_main", { mode: "boolean" }).notNull(),
    boundAt: integer("bound_at", { mode: "timestamp_ms" }).default(now).notNull(),
    retiredAt: integer("retired_at", { mode: "timestamp_ms" }),
  },
  (t) => [
    index("bot_binding_installation_idx").on(t.installationId),
    index("bot_binding_history_idx").on(t.botId, t.boundAt),
    uniqueIndex("bot_binding_active_bot")
      .on(t.botId)
      .where(sql`${t.retiredAt} is null`),
    uniqueIndex("bot_binding_active_profile")
      .on(t.installationId, t.profile)
      .where(sql`${t.retiredAt} is null`),
    uniqueIndex("bot_binding_active_proof")
      .on(t.installationId, t.proof)
      .where(sql`${t.retiredAt} is null`),
    uniqueIndex("bot_binding_main")
      .on(t.main)
      .where(sql`${t.main} = 1 and ${t.retiredAt} is null`),
  ],
);

export const installationRelations = defineRelationsPart(
  { hermesInstallation, botBinding },
  (r) => ({
    hermesInstallation: {
      bindings: r.many.botBinding({
        from: r.hermesInstallation.id,
        to: r.botBinding.installationId,
      }),
    },
    botBinding: {
      installation: r.one.hermesInstallation({
        from: r.botBinding.installationId,
        to: r.hermesInstallation.id,
        optional: false,
      }),
    },
  }),
);
