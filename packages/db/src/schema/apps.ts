import { sql } from "drizzle-orm";
import { blob, index, integer, primaryKey, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { user } from "./auth";
import { ACTOR_KINDS } from "./company";
import { versionColumns } from "./versions";

// Company apps (ADR-028): web projects Bots build in the working folder and publish, opened from the
// rail in an isolated frame. Each publish adds a version holding the built files, so the folder's
// draft never changes what people use, and a version taken back by undo is still whole.

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/** One file of a published build, by its path inside the build: its content and its type. */
export interface StoredAppFile {
  hash: string;
  size: number;
  type: string;
}

/** A collection of records an app keeps, with the JSON Schema each record must meet, if any. */
export interface StoredAppCollection {
  schema: Record<string, unknown> | null;
  /** Who has its rows; left out for a shared one. */
  access?: StoredCollectionAccess;
}

const COLLECTION_ACCESS = ["shared", "private", "managed"] as const;
/**
 * Who has a collection's rows: everyone the app is open to, each person only their own, or each
 * person their own and whoever manages the app all.
 */
export type StoredCollectionAccess = (typeof COLLECTION_ACCESS)[number];

/** Whose a row of a collection is, kept with the access it was written under. */
const keptFor = {
  access: text("access", { enum: COLLECTION_ACCESS }).default("shared").notNull(),
  /** The person's account id; empty for a shared row. */
  personId: text("person_id").default("").notNull(),
};

/** A page of the app the rail lists under its row: its path below the app's address and its title. */
export interface StoredAppPage {
  path: string;
  title: string;
}

/** What a publish found wrong in the build without refusing it, in words the Bot reads. */
export interface StoredAppProblem {
  file: string | null;
  message: string;
}

/**
 * Every version of a company app. A publish adds a row and a removal adds one marked removed; the
 * app's current state is its latest row. The files are kept by their hash in `app_file`.
 */
export const appVersion = sqliteTable(
  "app_version",
  {
    ...versionColumns(),
    description: text("description").notNull(),
    /** A Lucide icon's name, drawn on the rail. */
    icon: text("icon").notNull(),
    /** The pages the rail lists under the app while it is open, in the manifest's order. */
    pages: text("pages", { mode: "json" }).$type<StoredAppPage[]>().default([]).notNull(),
    /** The Bot the app's prompts reach. */
    bot: text("bot").notNull(),
    sourceInstallationId: text("source_installation_id").notNull(),
    backendInstallationId: text("backend_installation_id"),
    /** The working-folder folder it was published from, which holds its manifest. */
    folder: text("folder").notNull(),
    /** The procedures the app may call besides its own records, by name or `area.*`. */
    actions: text("actions", { mode: "json" }).$type<string[]>().default([]).notNull(),
    /** The origins outside the company the app's page may reach. */
    network: text("network", { mode: "json" }).$type<string[]>().default([]).notNull(),
    /** Whether the app's page may ask a model (`novogent.ask`), within the app's daily limits. */
    ask: integer("ask", { mode: "boolean" }).default(false).notNull(),
    collections: text("collections", { mode: "json" })
      .$type<Record<string, StoredAppCollection>>()
      .default({})
      .notNull(),
    /** The build's files by their path in it; the entry is `index.html`. */
    files: text("files", { mode: "json" }).$type<Record<string, StoredAppFile>>().notNull(),
    /**
     * The server part's files by their path in it, run by Hermes as a plugin; the entry is
     * `app.py`. Empty for an app with none.
     */
    backend: text("backend", { mode: "json" })
      .$type<Record<string, StoredAppFile>>()
      .default({})
      .notNull(),
    problems: text("problems", { mode: "json" }).$type<StoredAppProblem[]>().default([]).notNull(),
    /**
     * The person this version was published for. Its page reads the company, and reaches its Bot,
     * with no more than this person may do; null once their account is gone.
     */
    publisherId: text("publisher_id").references(() => user.id, { onDelete: "set null" }),
    /**
     * A routine, a card or a shared conversation published it with that person's rights, so its page
     * has what they were given by name and nothing of an owner's.
     */
    publisherUnattended: integer("publisher_unattended", { mode: "boolean" })
      .default(false)
      .notNull(),
    actorKind: text("actor_kind", { enum: ACTOR_KINDS }).notNull(),
    actorId: text("actor_id"),
  },
  (table) => [index("app_version_name_at_idx").on(table.name, table.at)],
);

/**
 * Who an app is open to. It starts with the person who asked for it. An app with no row is open to
 * nobody until an owner opens it. The row outlives a removal, so the name and its records stay
 * theirs. Every change is an audit entry with its undo.
 */
export const appAccess = sqliteTable("app_access", {
  app: text("app").primaryKey(),
  /** The person the app belongs to; null once their account is gone or when nobody asked for it. */
  userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
  /** Open to every account of the company. */
  everyone: integer("everyone", { mode: "boolean" }).default(false).notNull(),
});

/** The people an app was opened to by name, besides its person. An app open to everyone may keep them. */
export const appReader = sqliteTable(
  "app_reader",
  {
    app: text("app").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.app, table.userId] }),
    index("app_reader_user_idx").on(table.userId),
  ],
);

/**
 * What an app's page may spend a day on the model calls it asks for, in US cents, where an owner
 * chose other limits than the default. Every change is an audit entry with its undo.
 */
export const appAskLimit = sqliteTable("app_ask_limit", {
  app: text("app").primaryKey(),
  /** The most one person's use of the app may spend a day. */
  personCents: integer("person_cents").notNull(),
  /** The most the app may spend a day, whoever uses it. */
  appCents: integer("app_cents").notNull(),
});

/**
 * What the model calls of apps' pages used, summed per local day (`2026-12-09`), app, person, Bot,
 * model service and model. A call is counted on the row with an empty service and model before it
 * runs and moves to its model's row with its cost once it answered. `cost` is Hermes's estimate in
 * US dollars. Reading a person's sent mail and writing the notes of a call count here too, each under a
 * name of its own in place of an app.
 */
export const appAskUsage = sqliteTable(
  "app_ask_usage",
  {
    day: text("day").notNull(),
    app: text("app").notNull(),
    userId: text("user_id").notNull(),
    bot: text("bot").notNull(),
    service: text("service").notNull(),
    model: text("model").notNull(),
    calls: integer("calls").default(0).notNull(),
    inputTokens: integer("input_tokens").default(0).notNull(),
    outputTokens: integer("output_tokens").default(0).notNull(),
    cacheReadTokens: integer("cache_read_tokens").default(0).notNull(),
    reasoningTokens: integer("reasoning_tokens").default(0).notNull(),
    cost: real("cost").default(0).notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.day, table.app, table.userId, table.bot, table.service, table.model],
    }),
  ],
);

/** The content of a published file, kept once however many versions hold it. */
export const appFile = sqliteTable("app_file", {
  /** SHA-256 of the bytes, hex. */
  hash: text("hash").primaryKey(),
  size: integer("size").notNull(),
  bytes: blob("bytes", { mode: "buffer" }).notNull(),
});

/**
 * A record an app keeps in one of its collections: people change it through the app, Bots through
 * the same procedures. Every write is an audit entry with the record before it (ADR-004).
 */
export const appRecord = sqliteTable(
  "app_record",
  {
    app: text("app").notNull(),
    collection: text("collection").notNull(),
    ...keptFor,
    id: text("id").notNull(),
    data: text("data", { mode: "json" }).$type<unknown>().notNull(),
    /** Counts the record's writes, so a write made against an older one can be refused. */
    revision: integer("revision").default(1).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).default(now).notNull(),
    at: integer("at", { mode: "timestamp_ms" }).default(now).notNull(),
    actorKind: text("actor_kind", { enum: ACTOR_KINDS }).notNull(),
    actorId: text("actor_id"),
  },
  (table) => [
    primaryKey({
      columns: [table.app, table.collection, table.access, table.personId, table.id],
    }),
    index("app_record_collection_at_idx").on(table.app, table.collection, table.at),
  ],
);

/**
 * A file people put into an app, kept in one of its collections and read by whoever has that
 * collection's rows. A removed one keeps its bytes for 30 days, so an undo brings it back.
 */
export const appUpload = sqliteTable(
  "app_upload",
  {
    id: text("id").primaryKey(),
    app: text("app").notNull(),
    collection: text("collection").notNull(),
    ...keptFor,
    name: text("name").notNull(),
    type: text("type").notNull(),
    size: integer("size").notNull(),
    at: integer("at", { mode: "timestamp_ms" }).default(now).notNull(),
    removedAt: integer("removed_at", { mode: "timestamp_ms" }),
    // Last, so a read of the columns before it never walks the bytes.
    bytes: blob("bytes", { mode: "buffer" }).notNull(),
  },
  (table) => [index("app_upload_place_idx").on(table.app, table.collection, table.id)],
);

/** What went wrong while people used a version: an error its page threw, or a call it failed. */
export const appProblem = sqliteTable(
  "app_problem",
  {
    version: text("version").notNull(),
    /** The problem's kind and message hashed, so one problem seen often is one row. */
    key: text("key").notNull(),
    kind: text("kind", { enum: ["error", "call"] }).notNull(),
    message: text("message").notNull(),
    count: integer("count").default(1).notNull(),
    firstAt: integer("first_at", { mode: "timestamp_ms" }).default(now).notNull(),
    lastAt: integer("last_at", { mode: "timestamp_ms" }).default(now).notNull(),
  },
  (table) => [primaryKey({ columns: [table.version, table.key] })],
);
