import { sql } from "drizzle-orm";
import { blob, index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { ACTOR_KINDS } from "./company";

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
}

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
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    at: integer("at", { mode: "timestamp_ms" }).default(now).notNull(),
    removed: integer("removed", { mode: "boolean" }).default(false).notNull(),
    title: text("title").notNull(),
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
    actorKind: text("actor_kind", { enum: ACTOR_KINDS }).notNull(),
    actorId: text("actor_id"),
  },
  (table) => [index("app_version_name_at_idx").on(table.name, table.at)],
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
    primaryKey({ columns: [table.app, table.collection, table.id] }),
    index("app_record_collection_at_idx").on(table.app, table.collection, table.at),
  ],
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
