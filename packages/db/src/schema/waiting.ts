import { sql } from "drizzle-orm";
import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { user } from "./auth";

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/**
 * What a person repairs: a model account the Bots work on, one Bot's connection, or an everyday app
 * whose accounts every Bot of a Hermes home shares.
 */
export const REPAIR_KINDS = ["account", "connection", "app"] as const;

/**
 * Why it cannot be used. An account: no credit left, a refused key, an ended sign-in, a model it
 * does not have, or nothing connected. A connection: an ended sign-in, or a service that is `down`.
 * An app: an ended sign-in.
 */
export const REPAIR_CAUSES = [
  "credit",
  "key",
  "signIn",
  "model",
  "none",
  "down",
  // Nothing is out yet: an account's sign-in ends within days, so no work waits for it.
  "ending",
] as const;

/**
 * Why a piece of work waits. `limit`: until the plan's limit ends. `allowance`: until a limit the
 * owners set on unattended work has room again. `unread`: nobody reads its results, so it runs less
 * often, until the time it leaves out has passed or, without `until`, until somebody reads.
 */
export const HOLD_CAUSES = [
  "account",
  "connection",
  "failures",
  "limit",
  "allowance",
  "unread",
] as const;

/** A routine that failed because of a repair, for the press that runs it again afterwards. */
export interface FailedRoutine {
  botId: string;
  routineId: string;
  name: string;
}

/**
 * One thing a person has to repair before work can go on, however many routines wait for it. A
 * repaired one keeps its row with `closed_at`, so the same trouble soon after is not told again.
 */
export const repair = sqliteTable("repair", {
  /**
   * `account:<installation>:<service>[:<model>]`, `ending:<installation>:<service>`,
   * `connection:<bot>:<name>` or `app:<installation>:<app>`.
   */
  id: text("id").primaryKey(),
  kind: text("kind", { enum: REPAIR_KINDS }).notNull(),
  cause: text("cause", { enum: REPAIR_CAUSES }).notNull(),
  installationId: text("installation_id").notNull(),
  /** The Bot whose connection it is, or one that works on the account or with the app. */
  botId: text("bot_id").notNull(),
  /** The service or the app as Hermes names it, or the connection's name. */
  subject: text("subject").notNull(),
  model: text("model"),
  /** What a person calls the service. */
  name: text("name").notNull(),
  /** The person who connected it; null leaves it to the owners. */
  forUser: text("for_user").references(() => user.id, { onDelete: "set null" }),
  /** Every Bot on the account has a backup model, so nothing waits. */
  covered: integer("covered", { mode: "boolean" }).default(false).notNull(),
  failed: text("failed", { mode: "json" })
    .$type<FailedRoutine[]>()
    .default(sql`'[]'`)
    .notNull(),
  since: integer("since", { mode: "timestamp_ms" }).default(now).notNull(),
  /** When a sign-in that still works will end, where its service says so. */
  endsAt: integer("ends_at", { mode: "timestamp_ms" }),
  /** When people were last told, and how many times. */
  askedAt: integer("asked_at", { mode: "timestamp_ms" }),
  asked: integer("asked").default(0).notNull(),
  closedAt: integer("closed_at", { mode: "timestamp_ms" }),
});

/**
 * A routine switched off, or a card parked, until what it needs is back; ending the wait releases
 * exactly these. `trying`: a person ran a paused routine to see whether it works again. `passed`:
 * somebody started it all the same, so it is left alone until the repair is closed.
 */
export const workHold = sqliteTable(
  "work_hold",
  {
    botId: text("bot_id").notNull(),
    kind: text("kind", { enum: ["routine", "card"] }).notNull(),
    workId: text("work_id").notNull(),
    /** The routine's name; empty for a card, whose name the board keeps. */
    name: text("name").default("").notNull(),
    cause: text("cause", { enum: HOLD_CAUSES }).notNull(),
    repairId: text("repair_id").references(() => repair.id, { onDelete: "cascade" }),
    state: text("state", { enum: ["held", "trying", "passed"] })
      .default("held")
      .notNull(),
    /** Hermes's words for the failure and how often it came, for a routine paused after failures. */
    reason: text("reason"),
    times: integer("times"),
    /** When the run it waits with was due, and when a limit ends. */
    dueAt: integer("due_at", { mode: "timestamp_ms" }),
    until: integer("until", { mode: "timestamp_ms" }),
    /** The run that was due is left out when the wait ends. */
    skip: integer("skip", { mode: "boolean" }).default(false).notNull(),
    at: integer("at", { mode: "timestamp_ms" }).default(now).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.botId, table.kind, table.workId] }),
    index("work_hold_repair_idx").on(table.repairId),
  ],
);

/** What a routine's runs say about it: how often it failed alike, and which connections it reads. */
export const routineWatch = sqliteTable(
  "routine_watch",
  {
    botId: text("bot_id").notNull(),
    routineId: text("routine_id").notNull(),
    /** The newest run already looked at. */
    runAt: integer("run_at", { mode: "timestamp_ms" }),
    /** That run failed over an account or a connection, which its repair tells. */
    explained: integer("explained", { mode: "boolean" }).default(false).notNull(),
    /** The cause its failures in a row share, how many there were and when the first was. */
    cause: text("cause"),
    failures: integer("failures").default(0).notNull(),
    firstAt: integer("first_at", { mode: "timestamp_ms" }),
    /** Runs in a row that found nothing to report, and when the first of them was. */
    quiet: integer("quiet").default(0).notNull(),
    quietSince: integer("quiet_since", { mode: "timestamp_ms" }),
    /** What a good run used: connections as Hermes names them, everyday apps as `app:<app>`. */
    sources: text("sources", { mode: "json" })
      .$type<string[]>()
      .default(sql`'[]'`)
      .notNull(),
  },
  (table) => [primaryKey({ columns: [table.botId, table.routineId] })],
);

/** A Bot's connection as Hermes last reported it, and who connected it. */
export const connectionState = sqliteTable(
  "connection_state",
  {
    botId: text("bot_id").notNull(),
    name: text("name").notNull(),
    state: text("state", { enum: ["ok", "signIn", "down"] })
      .default("ok")
      .notNull(),
    since: integer("since", { mode: "timestamp_ms" }).default(now).notNull(),
    connectedBy: text("connected_by").references(() => user.id, { onDelete: "set null" }),
  },
  (table) => [primaryKey({ columns: [table.botId, table.name] })],
);

/**
 * An everyday app's account that Novogent saw working in a Hermes home, and who connected it. One
 * never seen working has no row, because a first sign-in that failed is no lost one. What the
 * service calls the account, an address mostly, is not kept.
 */
export const hostedAccount = sqliteTable(
  "hosted_account",
  {
    installationId: text("installation_id").notNull(),
    /** Hermes's id of the account. */
    id: text("id").notNull(),
    /** The app as Hermes's catalog names it. */
    app: text("app").notNull(),
    /** The app's name for a person, once a page read the catalog. */
    name: text("name"),
    state: text("state", { enum: ["ok", "signIn"] })
      .default("ok")
      .notNull(),
    since: integer("since", { mode: "timestamp_ms" }).default(now).notNull(),
    /** Whom to tell about it; a guess where Hermes gave the account a new id. */
    connectedBy: text("connected_by").references(() => user.id, { onDelete: "set null" }),
    /**
     * Whose account it is: who signed in to it while this server watched, and nobody where that is
     * not certain. What only the account's own person may allow asks this, never `connectedBy`.
     */
    signedInBy: text("signed_in_by").references(() => user.id, { onDelete: "set null" }),
  },
  (table) => [primaryKey({ columns: [table.installationId, table.id] })],
);

/** When the accounts of a Hermes home were last read, so that one answer serves all its Bots. */
export const hostedRead = sqliteTable("hosted_read", {
  installationId: text("installation_id").primaryKey(),
  at: integer("at", { mode: "timestamp_ms" }).notNull(),
  /**
   * Since when Hermes lists no account although some are known: they were removed, or Hermes had no
   * sign-in of its own to ask with. Novogent does not ask by itself meanwhile.
   */
  emptySince: integer("empty_since", { mode: "timestamp_ms" }),
});
