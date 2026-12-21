import { createHash, randomBytes } from "node:crypto";
import { extname } from "node:path";

import type { Database } from "@novogent/db";
import { user } from "@novogent/db/schema/auth";
import {
  appFile,
  appProblem,
  appVersion,
  type StoredAppFile,
  type StoredAppProblem,
} from "@novogent/db/schema/apps";
import { appBackends, folder, type HermesHub } from "@novogent/hermes";
import { asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { z } from "zod";

import { iconMask } from "../company/page-styles";
import { CompanyDesk } from "../company/desk";
import { discoverBots } from "../company/identity";
import { entryMoment, recordChange, type Actor, type Tx } from "../company/policy";
import {
  APP_BACKEND_LIMITS,
  APP_BUILD_LIMITS,
  APP_MANIFEST,
  APP_MANIFEST_MAX,
  appManifestSchema,
  type AppBuildProblem,
  type AppHistory,
  type AppManifest,
  type AppProblem,
  type AppSummary,
} from "../schemas/apps";
import type { AppValues } from "../schemas/company";
import { jsonSchemaProblem } from "../schemas/views";

// Company apps (ADR-028). A publish reads the app's folder in the working folder (its manifest and
// its build) and keeps both as a new version, so what people open never changes under them while a
// Bot works on the draft, and an undo puts a whole earlier version back.

/** An app the caller names that is not published, or was removed. */
export class AppNotFound extends Error {
  override name = "AppNotFound";
}

/** A publish the folder cannot make, in words the Bot acts on. */
export class AppRefused extends Error {
  override name = "AppRefused";
}

/** A publish that would change the code Hermes runs for an app, asked for by someone not an owner. */
export class AppNeedsOwner extends Error {
  override name = "AppNeedsOwner";
}

/** A call to the server part of an app that has none. */
export class AppHasNoBackend extends Error {
  override name = "AppHasNoBackend";
}

type VersionRow = typeof appVersion.$inferSelect;
type VersionContent = Omit<VersionRow, "id" | "name" | "at" | "removed" | "actorKind" | "actorId">;

/** The icon an app gets when its manifest names one Lucide does not have. */
const FALLBACK_ICON = "app-window";
/** Built files a browser never asks for, kept out of the version. */
const SKIPPED = /\.map$/i;
/** What Python leaves beside a server part it ran, kept out of the version. */
const SKIPPED_BACKEND = /(?:^|\/)__pycache__\/|\.py[co]$/i;
/** The names Novogent writes beside a server part's files in its Hermes plugin. */
const RESERVED_BACKEND = new Set(["manifest.json", "novogent_entry.py"]);

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".htm": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".wasm": "application/wasm",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".pdf": "application/pdf",
};

/** The type a built file is served as. */
export const fileType = (path: string) =>
  TYPES[extname(path).toLowerCase()] ?? "application/octet-stream";

const newId = () => `app-${randomBytes(8).toString("hex")}`;
const hashOf = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");

const sameContent = (a: VersionContent, b: VersionContent) =>
  JSON.stringify([
    a.title,
    a.description,
    a.icon,
    a.pages,
    a.bot,
    a.folder,
    a.actions,
    a.network,
    a.collections,
    a.files,
    a.backend,
  ]) ===
  JSON.stringify([
    b.title,
    b.description,
    b.icon,
    b.pages,
    b.bot,
    b.folder,
    b.actions,
    b.network,
    b.collections,
    b.files,
    b.backend,
  ]);

/** One string for a server part's files, the same for the same files in any order. */
const backendDigest = (backend: Record<string, StoredAppFile>) =>
  hashOf(
    Buffer.from(
      JSON.stringify(
        Object.entries(backend)
          .map(([path, file]): [string, string] => [path, file.hash])
          .sort(([a], [b]) => (a < b ? -1 : 1)),
      ),
    ),
  );

const valuesOf = (row: VersionRow | undefined): AppValues | null =>
  row && !row.removed ? { version: row.id, title: row.title } : null;

async function latestRow(
  tx: Pick<Database, "select">,
  name: string,
): Promise<VersionRow | undefined> {
  const [row] = await tx
    .select()
    .from(appVersion)
    .where(eq(appVersion.name, name))
    .orderBy(desc(appVersion.at), desc(appVersion.id))
    .limit(1);
  return row;
}

/**
 * Writes an app's next version, or its removal when `next` is null, with its audit entry inside the
 * caller's transaction. Returns the entry, or null when nothing changed.
 */
export async function writeAppIn(
  tx: Tx,
  actor: Actor,
  name: string,
  next: VersionContent | null,
  { undoes = null, now = Date.now() }: { undoes?: string | null; now?: number } = {},
): Promise<string | null> {
  const previous = await latestRow(tx, name);
  const before = valuesOf(previous);
  if (next === null && !before) return null;
  if (next && before && previous && sameContent(previous, next)) return null;
  const content = next ?? previous;
  if (!content) return null;
  const at = await entryMoment(tx, now);
  const id = newId();
  await tx.insert(appVersion).values({
    id,
    name,
    at,
    removed: next === null,
    title: content.title,
    description: content.description,
    icon: content.icon,
    pages: content.pages,
    bot: content.bot,
    folder: content.folder,
    actions: content.actions,
    network: content.network,
    collections: content.collections,
    files: content.files,
    backend: content.backend,
    problems: content.problems,
    actorKind: actor.kind,
    actorId: actor.id,
  });
  return recordChange(tx, {
    actor,
    at,
    subject: "app",
    subjectId: name,
    before,
    after: next === null ? null : { version: id, title: next.title },
    undoes,
  });
}

/**
 * Puts back the app a change replaced, inside the caller's transaction: the version it named, as a
 * new version, or its removal when the app did not exist before.
 */
export async function restoreAppIn(
  tx: Tx,
  actor: Actor,
  name: string,
  before: AppValues | null,
  undoes: string,
): Promise<void> {
  if (!before) {
    await writeAppIn(tx, actor, name, null, { undoes });
    return;
  }
  const [row] = await tx
    .select()
    .from(appVersion)
    .where(eq(appVersion.id, before.version))
    .limit(1);
  if (!row) throw new AppNotFound(name);
  await writeAppIn(tx, actor, name, row, { undoes });
}

/** The zod issues of a manifest as lines a Bot fixes it from. */
const issuesOf = (error: z.ZodError) =>
  error.issues
    .slice(0, 5)
    .map((issue) => {
      const path = issue.path.map(String).join(".");
      return path ? `${path}: ${issue.message}` : issue.message;
    })
    .join("; ");

/** Reads and checks `novogent-app.json` in `folderPath`. */
async function readManifest(hub: HermesHub, folderPath: string): Promise<AppManifest> {
  let bytes: Buffer;
  try {
    bytes = await folder.readSmall(hub.api, `${folderPath}/${APP_MANIFEST}`, APP_MANIFEST_MAX);
  } catch (error) {
    if (error instanceof folder.FolderRefused)
      throw new AppRefused(
        error.reason === "too-large"
          ? `${APP_MANIFEST} is larger than ${APP_MANIFEST_MAX / 1024} KB.`
          : error.reason === "missing"
            ? `${folderPath} has no ${APP_MANIFEST}. Write one first: the guide's apps reference shows it.`
            : `${folderPath} is not a folder inside the working folder.`,
      );
    throw error;
  }
  let json: unknown;
  try {
    json = JSON.parse(bytes.toString("utf8"));
  } catch (error) {
    throw new AppRefused(
      `${APP_MANIFEST} is not JSON: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  const manifest = appManifestSchema.safeParse(json);
  if (!manifest.success) throw new AppRefused(`${APP_MANIFEST}: ${issuesOf(manifest.error)}`);
  return manifest.data;
}

/** Reads the build, refusing one that is missing, without `index.html` or too large. */
async function readBuild(hub: HermesHub, path: string) {
  try {
    const files = (await folder.readTree(hub.api, path, APP_BUILD_LIMITS)).filter(
      (file) => !SKIPPED.test(file.path),
    );
    if (!files.some((file) => file.path === "index.html"))
      throw new AppRefused(`${path} has no index.html. Build the app first.`);
    return files;
  } catch (error) {
    if (error instanceof folder.FolderRefused)
      throw new AppRefused(
        error.reason === "too-large"
          ? `${path} holds more than an app's build may: ${APP_BUILD_LIMITS.files} files, ` +
              `${APP_BUILD_LIMITS.fileBytes / 1024 / 1024} MB a file, ` +
              `${APP_BUILD_LIMITS.totalBytes / 1024 / 1024} MB in all. Publish the build folder only.`
          : error.reason === "missing"
            ? `${path} does not exist. Build the app first (its manifest names "build").`
            : `${path} is not a folder inside the working folder.`,
      );
    throw error;
  }
}

/** Reads the server part, refusing one that is missing, without `app.py` or too large. */
async function readBackend(hub: HermesHub, path: string) {
  try {
    const files = (await folder.readTree(hub.api, path, APP_BACKEND_LIMITS)).filter(
      (file) => !SKIPPED_BACKEND.test(file.path),
    );
    if (!files.some((file) => file.path === appBackends.APP_BACKEND_ENTRY))
      throw new AppRefused(
        `${path} has no ${appBackends.APP_BACKEND_ENTRY}, the file that defines the server part's router.`,
      );
    const reserved = files.find((file) => RESERVED_BACKEND.has(file.path));
    if (reserved)
      throw new AppRefused(`${path}/${reserved.path}: Novogent writes this name; rename the file.`);
    return files;
  } catch (error) {
    if (error instanceof folder.FolderRefused)
      throw new AppRefused(
        error.reason === "too-large"
          ? `${path} holds more than a server part may: ${APP_BACKEND_LIMITS.files} files, ` +
              `${APP_BACKEND_LIMITS.fileBytes / 1024 / 1024} MB a file, ` +
              `${APP_BACKEND_LIMITS.totalBytes / 1024 / 1024} MB in all.`
          : error.reason === "missing"
            ? `${path} does not exist, though the manifest names it as "backend".`
            : `${path} is not a folder inside the working folder.`,
      );
    throw error;
  }
}

/** What in `index.html` would load from the server's root instead of the app's own folder. */
function rootedReferences(page: string): string[] {
  return [...page.matchAll(/\b(?:src|href)\s*=\s*["'](\/(?!\/)[^"']*)["']/gi)].map(
    (match) => match[1] ?? "",
  );
}

/** What the build or the manifest gets wrong that does not stop the app from opening. */
function buildProblems(
  manifest: AppManifest,
  index: string,
  icon: string | null,
  callable: readonly string[],
): StoredAppProblem[] {
  const problems: AppBuildProblem[] = [];
  const rooted = rootedReferences(index);
  if (rooted.length > 0)
    problems.push({
      file: "index.html",
      message:
        `It loads ${rooted.slice(0, 3).join(", ")} from the server's root, where the app's files are not. ` +
        `Build with relative addresses (Vite: base: "./") and publish again.`,
    });
  if (!icon)
    problems.push({
      file: APP_MANIFEST,
      message: `Lucide has no icon named "${manifest.icon}"; the app shows ${FALLBACK_ICON} until it names one that exists.`,
    });
  for (const pattern of manifest.actions) {
    const area = pattern.endsWith(".*") ? pattern.slice(0, -1) : null;
    const found = area
      ? callable.some((name) => name.startsWith(area))
      : callable.includes(pattern);
    if (!found)
      problems.push({
        file: APP_MANIFEST,
        message: `No action an app may call is named ${pattern}. Find the names with find_novogent_action; owner-only actions are not for apps.`,
      });
  }
  return problems;
}

/** The Bot an app's prompts reach: the manifest's, the publishing Bot, or the main Bot. */
async function botOf(hub: HermesHub, manifest: AppManifest, actor: Actor): Promise<string> {
  const bots = await discoverBots(hub);
  const publisher = actor.kind === "bot" ? actor.id : null;
  if (publisher !== null && !bots.some((bot) => bot.botId === publisher))
    throw new AppRefused("The publishing Bot is no longer available.");
  if (manifest.bot) {
    if (!bots.some((bot) => bot.botId === manifest.bot))
      throw new AppRefused(`${APP_MANIFEST}: bot "${manifest.bot}" is not a Bot of this company.`);
    return manifest.bot;
  }
  if (publisher !== null) return publisher;
  const main = bots.find((bot) => bot.main);
  if (!main) throw new AppRefused("The company's main Bot is unavailable.");
  return main.botId;
}

const summaryOf = (row: VersionRow, by: AppSummary["by"]): AppSummary => {
  const files = Object.values(row.files);
  const backend = Object.values(row.backend);
  return {
    name: row.name,
    title: row.title,
    description: row.description,
    icon: row.icon,
    iconMask: iconMask(row.icon) ?? iconMask(FALLBACK_ICON) ?? "",
    pages: row.pages,
    bot: row.bot,
    folder: row.folder,
    version: row.id,
    at: row.at.getTime(),
    by,
    actions: row.actions,
    network: row.network,
    collections: Object.entries(row.collections).map(([name, collection]) => ({
      name,
      schema: collection.schema !== null,
    })),
    files: files.length,
    bytes: files.reduce((total, file) => total + file.size, 0),
    backend:
      backend.length > 0
        ? {
            files: backend.length,
            bytes: backend.reduce((total, file) => total + file.size, 0),
          }
        : null,
    problems: row.problems,
  };
};

/** Who a call to a server part is made for, as the part reads it. */
export type AppBackendCaller = appBackends.AppBackendCaller;

/** The company's apps: their versions, the current ones, publishing and removing them. */
export class AppDesk extends CompanyDesk {
  constructor(
    private readonly db: Database,
    options: { now?: () => number } = {},
  ) {
    super(options.now);
  }

  private async people(rows: readonly { actorKind: string; actorId: string | null }[]) {
    const ids = [
      ...new Set(
        rows.flatMap((row) => (row.actorKind === "person" && row.actorId ? [row.actorId] : [])),
      ),
    ];
    if (ids.length === 0) return new Map<string, string>();
    const found = await this.db
      .select({ id: user.id, name: user.name })
      .from(user)
      .where(inArray(user.id, ids));
    return new Map(found.map((row) => [row.id, row.name]));
  }

  private byOf(
    row: { actorKind: VersionRow["actorKind"]; actorId: string | null },
    names: Map<string, string>,
  ) {
    return {
      kind: row.actorKind,
      id: row.actorId,
      name:
        row.actorKind === "bot"
          ? row.actorId
          : row.actorId
            ? (names.get(row.actorId) ?? null)
            : null,
    };
  }

  /** Every published app as it stands, by title. */
  async list(): Promise<AppSummary[]> {
    const rows = await this.db
      .select()
      .from(appVersion)
      .orderBy(asc(appVersion.name), desc(appVersion.at), desc(appVersion.id));
    const current = new Map<string, VersionRow>();
    for (const row of rows) if (!current.has(row.name)) current.set(row.name, row);
    const live = [...current.values()].filter((row) => !row.removed);
    const names = await this.people(live);
    return live
      .map((row) => summaryOf(row, this.byOf(row, names)))
      .sort((a, b) => a.title.localeCompare(b.title));
  }

  /** The current version of `name`, or null for an app not published or removed. */
  async current(name: string): Promise<VersionRow | null> {
    const row = await latestRow(this.db, name);
    return row && !row.removed ? row : null;
  }

  /** One app as it stands. */
  async summary(name: string): Promise<AppSummary> {
    const row = await this.current(name);
    if (!row) throw new AppNotFound(name);
    return summaryOf(row, this.byOf(row, await this.people([row])));
  }

  /** When each version of `name` took over, oldest first; empty for an app never published. */
  async history(name: string): Promise<AppHistory> {
    const rows = await this.db
      .select({
        id: appVersion.id,
        at: appVersion.at,
        removed: appVersion.removed,
        actorKind: appVersion.actorKind,
        actorId: appVersion.actorId,
      })
      .from(appVersion)
      .where(eq(appVersion.name, name))
      .orderBy(asc(appVersion.at), asc(appVersion.id));
    const names = await this.people(rows);
    return rows.map((row) => ({
      id: row.id,
      at: row.at.getTime(),
      removed: row.removed,
      by: this.byOf(row, names),
    }));
  }

  /** One version by its id, removals included; null for an id no version has. */
  async version(id: string): Promise<VersionRow | null> {
    const [row] = await this.db.select().from(appVersion).where(eq(appVersion.id, id)).limit(1);
    return row ?? null;
  }

  /** The bytes of a built file, by its hash. */
  async file(hash: string): Promise<Buffer | null> {
    const [row] = await this.db
      .select({ bytes: appFile.bytes })
      .from(appFile)
      .where(eq(appFile.hash, hash))
      .limit(1);
    return row?.bytes ?? null;
  }

  /** The digest of the server part each app's Hermes plugin was last seen running. */
  private readonly running = new Map<string, string>();

  /**
   * Publishes the app in `folderPath`: its manifest and its build become the app's next version.
   * The same manifest and build as the current version add nothing. `callable` names the actions
   * an app may run, which the manifest's `actions` are checked against. A publish that changes the
   * server part needs `owner`, and Hermes runs the new part before the version is kept.
   */
  async publish(
    hub: HermesHub,
    actor: Actor,
    folderPath: string,
    callable: readonly string[],
    { owner = false }: { owner?: boolean } = {},
  ): Promise<{ app: AppSummary; changed: boolean }> {
    const manifest = await readManifest(hub, folderPath);
    const built = await readBuild(hub, `${folderPath}/${manifest.build}`);
    const server = manifest.backend
      ? await readBackend(hub, `${folderPath}/${manifest.backend}`)
      : [];
    for (const [name, collection] of Object.entries(manifest.collections)) {
      const problem = collection.schema ? jsonSchemaProblem(collection.schema) : null;
      if (problem) throw new AppRefused(`${APP_MANIFEST}: collections.${name}.schema: ${problem}`);
    }
    const bot = await botOf(hub, manifest, actor);
    const index = built.find((file) => file.path === "index.html")?.bytes.toString("utf8") ?? "";
    const iconFound = iconMask(manifest.icon) !== null;
    const blobs = new Map<string, Buffer>();
    const keep = (path: string, bytes: Buffer): StoredAppFile => {
      const hash = hashOf(bytes);
      blobs.set(hash, bytes);
      return { hash, size: bytes.byteLength, type: fileType(path) };
    };
    const files: Record<string, StoredAppFile> = {};
    for (const file of built) files[file.path] = keep(file.path, file.bytes);
    const backend: Record<string, StoredAppFile> = {};
    for (const file of server) backend[file.path] = keep(file.path, file.bytes);
    const current = await this.current(manifest.name);
    const digest = backendDigest(backend);
    const newBackend = digest !== backendDigest(current?.backend ?? {});
    if (newBackend && !owner)
      throw new AppNeedsOwner(
        "Only an owner's own message publishes or changes an app's server part, since Hermes runs its code. " +
          "Ask an owner to ask you for it, or publish the app without the change to its backend folder.",
      );
    // Hermes changes first: a refusal leaves the current version as it is, and a version kept
    // after Hermes took the part is brought in line again by the next call.
    if (newBackend && server.length > 0)
      await this.install(hub, manifest.name, manifest.title, digest, server);
    if (newBackend && server.length === 0) await this.uninstall(hub, manifest.name);
    const content: VersionContent = {
      title: manifest.title,
      description: manifest.description,
      icon: iconFound ? manifest.icon : FALLBACK_ICON,
      pages: manifest.pages,
      bot,
      folder: folderPath,
      actions: manifest.actions,
      network: manifest.network,
      collections: Object.fromEntries(
        Object.entries(manifest.collections).map(([name, collection]) => [
          name,
          { schema: collection.schema ?? null },
        ]),
      ),
      files,
      backend,
      problems: buildProblems(manifest, index, iconFound ? manifest.icon : null, callable),
    };
    const entry = await this.db.transaction(
      async (tx) => {
        const known = new Set(
          (
            await tx
              .select({ hash: appFile.hash })
              .from(appFile)
              .where(inArray(appFile.hash, [...blobs.keys()]))
          ).map((row) => row.hash),
        );
        for (const [hash, bytes] of blobs)
          if (!known.has(hash))
            await tx.insert(appFile).values({ hash, size: bytes.byteLength, bytes });
        return writeAppIn(tx, actor, manifest.name, content, { now: this.now() });
      },
      { behavior: "immediate" },
    );
    if (entry) this.changed();
    return { app: await this.summary(manifest.name), changed: entry !== null };
  }

  private async uninstall(hub: HermesHub, name: string): Promise<void> {
    await appBackends.removeAppBackend(hub, name);
    this.running.delete(name);
  }

  private async install(
    hub: HermesHub,
    name: string,
    title: string,
    digest: string,
    files: readonly { path: string; bytes: Buffer }[],
  ): Promise<void> {
    try {
      await appBackends.installAppBackend(hub, name, { title, digest, files });
      this.running.set(name, digest);
    } catch (error) {
      if (error instanceof appBackends.AppBackendRefused)
        throw new AppRefused(`Hermes would not run the server part:\n${error.message}`);
      throw error;
    }
  }

  /**
   * Brings the Hermes plugin of `name` in line with its current version after an undo or before a
   * call: the server part it holds running, or none for an app without one or removed. What fails
   * is kept as a problem of the version, and the next call to the part tries again.
   */
  async syncBackend(hub: HermesHub, name: string): Promise<void> {
    const row = await this.current(name);
    const files = Object.entries(row?.backend ?? {});
    try {
      if (!row || files.length === 0) {
        await this.uninstall(hub, name);
        return;
      }
      const digest = backendDigest(row.backend);
      if ((await appBackends.runningAppBackend(hub, name)) === digest) {
        this.running.set(name, digest);
        return;
      }
      const stored = await Promise.all(
        files.map(async ([path, file]) => {
          const bytes = await this.file(file.hash);
          if (!bytes) throw new Error(`the stored copy of ${path} is missing`);
          return { path, bytes };
        }),
      );
      await this.install(hub, name, row.title, digest, stored);
    } catch (error) {
      // A removed app has no version to keep the problem on; its plugin goes at the next sync.
      if (!row) return;
      await this.report(row.id, [
        {
          kind: "call",
          message:
            `Hermes did not take the server part: ${error instanceof Error ? error.message : String(error)}`.slice(
              0,
              500,
            ),
        },
      ]);
    }
  }

  /**
   * Calls the server part of `name` for `caller`; its answer comes back whatever its status, and
   * an answer of 500 or more is kept as a problem of the version for its Bot to read.
   */
  async callBackend(
    hub: HermesHub,
    name: string,
    request: {
      method: string;
      path: string;
      query?: Record<string, string>;
      body?: unknown;
    },
    caller: AppBackendCaller,
  ): Promise<{ status: number; body: unknown }> {
    const row = await this.current(name);
    if (!row) throw new AppNotFound(name);
    if (Object.keys(row.backend).length === 0) throw new AppHasNoBackend(name);
    if (this.running.get(name) !== backendDigest(row.backend)) await this.syncBackend(hub, name);
    const where = `${request.method} /${request.path}`;
    try {
      const answer = await appBackends.callAppBackend(hub, name, { ...request, caller });
      if (answer.status >= 500) {
        const body = typeof answer.body === "string" ? answer.body : JSON.stringify(answer.body);
        await this.report(row.id, [
          {
            kind: "call",
            message: `The server part answered ${answer.status} to ${where}: ${body ?? ""}`.slice(
              0,
              500,
            ),
          },
        ]);
      }
      return answer;
    } catch (error) {
      if (error instanceof appBackends.AppBackendTimeout)
        await this.report(row.id, [{ kind: "call", message: `${where}: ${error.message}` }]);
      throw error;
    }
  }

  /**
   * Takes an app off the rail and its server part out of Hermes; its records stay, and an undo
   * brings the version back.
   */
  async remove(hub: HermesHub, actor: Actor, name: string): Promise<void> {
    const row = await this.current(name);
    if (!row) throw new AppNotFound(name);
    if (Object.keys(row.backend).length > 0) await this.uninstall(hub, name);
    await this.db.transaction(
      async (tx) => {
        if (!(await writeAppIn(tx, actor, name, null, { now: this.now() })))
          throw new AppNotFound(name);
      },
      { behavior: "immediate" },
    );
    this.changed();
  }

  /** Keeps what went wrong while a person used a version: one row a problem, counted. */
  async report(version: string, problems: readonly { kind: "error" | "call"; message: string }[]) {
    const known = await this.version(version);
    if (!known || known.removed) throw new AppNotFound(version);
    const at = new Date(this.now());
    for (const problem of problems) {
      const key = createHash("sha256")
        .update(`${problem.kind}\0${problem.message}`)
        .digest("hex")
        .slice(0, 32);
      await this.db
        .insert(appProblem)
        .values({
          version,
          key,
          kind: problem.kind,
          message: problem.message,
          firstAt: at,
          lastAt: at,
        })
        .onConflictDoUpdate({
          target: [appProblem.version, appProblem.key],
          set: { count: sql`${appProblem.count} + 1`, lastAt: at },
        });
    }
  }

  /** What went wrong while people used the current version of `name`, the latest first. */
  async problems(name: string): Promise<AppProblem[]> {
    const row = await this.current(name);
    if (!row) throw new AppNotFound(name);
    const rows = await this.db
      .select()
      .from(appProblem)
      .where(eq(appProblem.version, row.id))
      .orderBy(desc(appProblem.lastAt))
      .limit(50);
    return rows.map((problem) => ({
      version: problem.version,
      kind: problem.kind,
      message: problem.message,
      count: problem.count,
      firstAt: problem.firstAt.getTime(),
      lastAt: problem.lastAt.getTime(),
    }));
  }

  /** Tells open screens that an app changed. */
  settled(): void {
    this.changed();
  }
}

const desks = new WeakMap<Database, AppDesk>();

/** The one app desk of a database, so its listeners are shared. */
export function appDesk(db: Database): AppDesk {
  let desk = desks.get(db);
  if (!desk) {
    desk = new AppDesk(db);
    desks.set(db, desk);
  }
  return desk;
}
