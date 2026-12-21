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

/** Pairing establishes trust. Only a separate readiness check may admit this home to the roster. */
export const hermesPeer = sqliteTable("hermes_peer", {
  installationId: text("installation_id")
    .primaryKey()
    .references(() => hermesInstallation.id),
  label: text("label").notNull(),
  address: text("address").notNull(),
  version: text("version").notNull(),
  credentialDigest: text("credential_digest"),
  paused: integer("paused", { mode: "boolean" }).notNull().default(false),
  admittedAt: integer("admitted_at", { mode: "timestamp_ms" }),
  lastSeenAt: integer("last_seen_at", { mode: "timestamp_ms" }).notNull(),
});

export const hermesTrustEvent = sqliteTable(
  "hermes_trust_event",
  {
    id: text("id").primaryKey(),
    installationId: text("installation_id").references(() => hermesInstallation.id),
    actorId: text("actor_id").notNull(),
    action: text("action", {
      enum: ["grant", "pair", "rotate", "rename", "disconnect", "reconnect", "revoke"],
    }).notNull(),
    at: integer("at", { mode: "timestamp_ms" }).default(now).notNull(),
  },
  (t) => [index("hermes_trust_history_idx").on(t.installationId, t.at)],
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

/** Last verified public roster. A snapshot can describe an offline Bot but never authorize a call. */
export const hermesDirectory = sqliteTable("hermes_directory", {
  installationId: text("installation_id")
    .primaryKey()
    .references(() => hermesInstallation.id),
  members: text("members", { mode: "json" }).$type<unknown>().notNull(),
  recordedAt: integer("recorded_at", { mode: "timestamp_ms" }).notNull(),
});

/** Only a company-issued relay may name a Bot from a different installation in history. */
export const teammateReceipt = sqliteTable("teammate_receipt", {
  digest: text("digest").primaryKey(),
});

export const installationRelations = defineRelationsPart(
  { hermesInstallation, botBinding, hermesPeer, hermesTrustEvent, hermesDirectory },
  (r) => ({
    hermesInstallation: {
      directory: r.one.hermesDirectory({
        from: r.hermesInstallation.id,
        to: r.hermesDirectory.installationId,
      }),
      peer: r.one.hermesPeer({
        from: r.hermesInstallation.id,
        to: r.hermesPeer.installationId,
      }),
      events: r.many.hermesTrustEvent({
        from: r.hermesInstallation.id,
        to: r.hermesTrustEvent.installationId,
      }),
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
