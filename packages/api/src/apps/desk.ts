import { ORPCError } from "@orpc/server";
import { createHash, randomBytes } from "node:crypto";
import { extname } from "node:path";

import type { Database } from "@novogent/db";
import { openAccount } from "@novogent/auth/people";
import { user } from "@novogent/db/schema/auth";
import {
  appFile,
  appProblem,
  appRecord,
  appVersion,
  type StoredAppFile,
  type StoredAppProblem,
  type StoredCollectionAccess,
} from "@novogent/db/schema/apps";
import { appBackends, type HermesHub } from "@novogent/hermes";
import { pageFonts, type PageFontFamily } from "@novogent/tokens/page";
import { asc, count, desc, eq, inArray, sql } from "drizzle-orm";

import { unpackSource } from "../company/app-source-actions";
import { iconMask, pageStyles } from "../company/page-styles";
import { CompanyDesk, writeVersion, type VersionOptions } from "../company/desk";
import { installationOf, verifyTargets } from "../company/identity";
import { accessFor } from "../access/access";
import { runAppSourceAction } from "../company/ability-dispatch";
import { activeBinding } from "../company/bindings";
import { placeAway } from "../company/command-place";
import { companyHomes, type CompanySource } from "../company/installations";
import { locateProfile } from "../company/profile-dispatch";
import { type Actor, type Tx } from "@novogent/db/audit";
import {
  APP_MANIFEST,
  type AppAskState,
  type AppAudienceState,
  type AppBuildProblem,
  type AppHistory,
  type AppManifest,
  type AppProblem,
  type AppSummary,
} from "../schemas/apps";
import type { AppAskLimits, AppAudienceValues, AppValues } from "../schemas/company";
import {
  decides,
  knows,
  opens,
  publishes,
  readAudience,
  readAudiences,
  sameAudience,
  writeAudienceIn,
  type AppViewer,
} from "./audience";
import { askedToday, readAskLimits, writeAskLimitsIn } from "./ask-limits";
import { PAGE_STYLES, pageProblems } from "./page";
import { peopleNamed } from "./people";
import { AppRefused } from "./refusal";

export { AppRefused } from "./refusal";

// Company apps (ADR-028). A publish reads the app's folder in the working folder (its manifest and
// its build) and keeps both as a new version, so what people open never changes under them while a
// Bot works on the draft, and an undo puts a whole earlier version back.

/** An app the caller names that is not published, or was removed. */
export class AppNotFound extends Error {
  override name = "AppNotFound";
}

/** A publish that would change the code Hermes runs for an app, asked for by someone not an owner. */
export class AppNeedsOwner extends Error {
  override name = "AppNeedsOwner";
}

/** What the caller asks of an app is for its person or an owner; the message says whose it is to do. */
export class AppNotTheirs extends Error {
  override name = "AppNotTheirs";
}

/** The audience moved on since the screen that changes it was drawn. */
export class AudienceMoved extends Error {
  override name = "AudienceMoved";
}

/** A call to the server part of an app that has none. */
export class AppHasNoBackend extends Error {
  override name = "AppHasNoBackend";
}

type VersionRow = typeof appVersion.$inferSelect;
type VersionContent = Omit<VersionRow, "id" | "name" | "at" | "removed" | "actorKind" | "actorId">;

/** The icon an app gets when its manifest names one Lucide does not have. */
const FALLBACK_ICON = "app-window";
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
    a.sourceInstallationId,
    a.backendInstallationId,
    a.folder,
    a.actions,
    a.network,
    a.ask,
    a.collections,
    a.files,
    a.backend,
    a.publisherId,
    a.publisherUnattended,
  ]) ===
  JSON.stringify([
    b.title,
    b.description,
    b.icon,
    b.pages,
    b.bot,
    b.sourceInstallationId,
    b.backendInstallationId,
    b.folder,
    b.actions,
    b.network,
    b.ask,
    b.collections,
    b.files,
    b.backend,
    b.publisherId,
    b.publisherUnattended,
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
  options: VersionOptions = {},
): Promise<string | null> {
  const previous = await latestRow(tx, name);
  const change = {
    actor,
    subject: "app" as const,
    name,
    id: newId(),
    previous,
    next,
    same: sameContent,
  };
  return writeVersion(tx, change, options, (row, content) =>
    tx.insert(appVersion).values({
      ...row,
      title: content.title,
      description: content.description,
      icon: content.icon,
      pages: content.pages,
      bot: content.bot,
      sourceInstallationId: content.sourceInstallationId,
      backendInstallationId: content.backendInstallationId,
      folder: content.folder,
      actions: content.actions,
      network: content.network,
      ask: content.ask,
      collections: content.collections,
      files: content.files,
      backend: content.backend,
      problems: content.problems,
      publisherId: content.publisherId,
      publisherUnattended: content.publisherUnattended,
    }),
  );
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

/** What in `index.html` would load from the server's root instead of the app's own folder. */
function rootedReferences(page: string): string[] {
  return [...page.matchAll(/\b(?:src|href)\s*=\s*["'](\/(?!\/)[^"']*)["']/gi)].map(
    (match) => match[1] ?? "",
  );
}

/** Where a publish reads an app: a folder with a manifest and a build, or one HTML file. */
export type AppSource = { folder: string } | { page: string };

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

/** Whether the viewer may have an app's page talk with `bot`: an owner, or whoever talks with it. */
const mayName = async (db: Database, viewer: AppViewer, bot: string): Promise<boolean> =>
  viewer.owner ||
  (viewer.userId !== null && (await accessFor({ db }, viewer.userId)).may(bot, "message"));

/**
 * Refuses a server part from a Bot that could not write into the main Hermes itself. The part runs
 * inside that process, so a Bot on another computer, or one whose commands a container holds, would
 * leave its place with one owner's message.
 */
async function requireHost(source: CompanySource, actor: Actor, main: string): Promise<void> {
  if (actor.kind !== "bot") return;
  const { installationId } = await activeBinding(source.db, actor.id);
  if (installationId === main && (await placeAway(source, actor.id)) === null) return;
  throw new AppNeedsOwner(
    "A server part runs inside the company's main Hermes, and you work on another computer or in a container. " +
      "An owner publishes it from their own device, or asks a Bot whose commands run on the main computer.",
  );
}

async function publication(
  source: CompanySource,
  actor: Actor,
  viewer: AppViewer,
  from: AppSource,
  home?: string,
) {
  const homes = await companyHomes(source.db);
  const main = homes.find((row) => row.primary);
  if (!main) throw new ORPCError("SERVICE_UNAVAILABLE");
  const publisher = actor.kind === "bot" ? actor.id : null;
  const by = publisher ? await activeBinding(source.db, publisher).catch(() => null) : null;
  if (publisher && !by) throw new AppRefused("The publishing Bot is no longer available.");
  const selected = home === "primary" ? main.id : (home ?? by?.installationId ?? main.id);
  const target = homes.find((row) => row.id === selected)?.target;
  if (!target) throw new AppRefused("The selected installation is unavailable.");
  if (by && by.installationId !== selected)
    throw new AppRefused("A Bot can publish only from its own installation.");
  if (selected === main.id) await verifyTargets(await source.hermes());
  const id = publisher ?? target;
  const build = await runAppSourceAction(source, id, { op: "pack", ...from });
  if (!build.ok && build.reason === "unavailable") throw new ORPCError("SERVICE_UNAVAILABLE");
  const files = unpackSource(build);
  const bot = files.manifest.bot ?? id;
  // A Bot the person may not talk with is answered like one that is not there.
  const nameable = bot === id || (await mayName(source.db, viewer, bot));
  const verified = nameable ? await locateProfile(source, bot).catch(() => null) : null;
  if (!verified || verified.bot.installationId !== selected)
    throw new AppRefused(`${APP_MANIFEST}: bot is not on the selected installation.`);
  await verified.verify();
  return { ...files, bot, selected, main: main.id };
}

const summaryOf = (
  row: VersionRow,
  by: AppSummary["by"],
  audience: AppAudienceValues,
  viewer: AppViewer,
  names: ReadonlyMap<string, string>,
): AppSummary => {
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
    sourceInstallationId: row.sourceInstallationId,
    backendInstallationId: row.backendInstallationId,
    folder: row.folder,
    version: row.id,
    at: row.at.getTime(),
    by,
    actions: row.actions,
    network: row.network,
    ask: row.ask,
    collections: Object.entries(row.collections).map(([name, collection]) => ({
      name,
      schema: collection.schema !== null,
      access: collection.access ?? "shared",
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
    access: {
      opens: opens(audience, viewer),
      publishes: publishes(audience, viewer),
      removes: decides(audience, viewer),
      decides: decides(audience, viewer),
      everyone: audience.everyone,
      people: audience.people.length,
      person: audience.person
        ? { id: audience.person, name: names.get(audience.person) ?? "" }
        : null,
    },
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

  private async people(
    rows: readonly { actorKind: string; actorId: string | null }[],
    more: readonly (string | null)[] = [],
  ) {
    const ids = [
      ...new Set([
        ...rows.flatMap((row) => (row.actorKind === "person" && row.actorId ? [row.actorId] : [])),
        ...more.flatMap((id) => id ?? []),
      ]),
    ];
    return peopleNamed(this.db, ids);
  }

  /** The collections whose kept records the manifest's access no longer finds. */
  private async leftBehind(manifest: AppManifest): Promise<StoredAppProblem[]> {
    const kept = await this.db
      .select({ collection: appRecord.collection, access: appRecord.access, records: count() })
      .from(appRecord)
      .where(eq(appRecord.app, manifest.name))
      .groupBy(appRecord.collection, appRecord.access);
    return kept.flatMap(({ collection, access, records }) => {
      const now = manifest.collections[collection]?.access;
      return now === undefined || now === access
        ? []
        : [
            {
              file: APP_MANIFEST,
              message:
                `${collection} is ${now} now, and ${records} records written while it was ${access} are not shown. ` +
                "They stay kept: put its access back, or name a new collection for the new access.",
            },
          ];
    });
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

  /** Every published app the viewer knows of, by title. */
  async list(viewer: AppViewer): Promise<AppSummary[]> {
    const rows = await this.db
      .select()
      .from(appVersion)
      .orderBy(asc(appVersion.name), desc(appVersion.at), desc(appVersion.id));
    const current = new Map<string, VersionRow>();
    for (const row of rows) if (!current.has(row.name)) current.set(row.name, row);
    const audienceOf = await readAudiences(this.db);
    const live = [...current.values()].filter(
      (row) => !row.removed && knows(audienceOf(row.name), viewer),
    );
    const names = await this.people(
      live,
      live.map((row) => audienceOf(row.name).person),
    );
    return live
      .map((row) => summaryOf(row, this.byOf(row, names), audienceOf(row.name), viewer, names))
      .sort((a, b) => a.title.localeCompare(b.title));
  }

  /** The current version of `name`, or null for an app not published or removed. */
  async current(name: string): Promise<VersionRow | null> {
    const row = await latestRow(this.db, name);
    return row && !row.removed ? row : null;
  }

  /**
   * The current version and audience of `name` when they pass `may`. An app the viewer may not
   * know of reads as one that was never published.
   */
  private async known(
    name: string,
    viewer: AppViewer,
    may: (audience: AppAudienceValues, viewer: AppViewer) => boolean = knows,
  ) {
    const [row, audience] = await Promise.all([this.current(name), readAudience(this.db, name)]);
    if (!row || !knows(audience, viewer)) throw new AppNotFound(name);
    if (!may(audience, viewer))
      throw new AppNotTheirs(
        opens(audience, viewer)
          ? "Only the person this app belongs to, or an owner, does this."
          : "This app is not open to you. Open it to yourself first, under who can open it.",
      );
    return { row, audience };
  }

  /** The current version of `name`, or the one asked for, for a viewer the app is open to. */
  async opened(name: string, viewer: AppViewer, version?: string): Promise<VersionRow> {
    const { row } = await this.known(name, viewer, opens);
    return version === undefined || version === row.id ? row : this.earlier(name, version);
  }

  /** A version of `name` by its id, as long as it held a build. */
  private async earlier(name: string, id: string): Promise<VersionRow> {
    const row = await this.version(id);
    if (!row || row.name !== name || row.removed) throw new AppNotFound(name);
    return row;
  }

  /** One app as it stands. */
  async summary(name: string, viewer: AppViewer): Promise<AppSummary> {
    const { row, audience } = await this.known(name, viewer);
    const names = await this.people([row], [audience.person]);
    return summaryOf(row, this.byOf(row, names), audience, viewer, names);
  }

  /** Who `name` is open to and who it could be, for whoever decides it. */
  async audience(name: string, viewer: AppViewer): Promise<AppAudienceState> {
    const { audience } = await this.known(name, viewer, decides);
    const all = await this.db
      .select({ id: user.id, name: user.name })
      .from(user)
      .where(openAccount)
      .orderBy(asc(user.name), asc(user.id));
    return {
      person: all.find((one) => one.id === audience.person) ?? null,
      everyone: audience.everyone,
      people: all.filter((one) => audience.people.includes(one.id)),
      choices: all.filter((one) => one.id !== audience.person),
    };
  }

  /** Changes who `name` is open to, when it still stands as the screen that asks showed it. */
  async setAudience(
    actor: Actor,
    name: string,
    viewer: AppViewer,
    seen: Pick<AppAudienceValues, "everyone" | "people">,
    next: Pick<AppAudienceValues, "everyone" | "people">,
  ): Promise<AppAudienceState> {
    await this.known(name, viewer, decides);
    const entry = await this.db.transaction(
      async (tx) => {
        const audience = await readAudience(tx, name);
        if (!decides(audience, viewer)) throw new AppNotFound(name);
        const { person } = audience;
        if (!sameAudience(audience, { person, ...seen })) throw new AudienceMoved(name);
        return writeAudienceIn(tx, actor, name, { person, ...next }, { now: this.now() });
      },
      { behavior: "immediate" },
    );
    if (entry) this.changed();
    return this.audience(name, viewer);
  }

  /** What the app may spend a day on its page's model calls, and what it spent today. */
  async asking(name: string, viewer: AppViewer): Promise<AppAskState> {
    await this.known(name, viewer);
    const [limits, today] = await Promise.all([
      readAskLimits(this.db, name),
      askedToday(this.db, name, null, this.now()),
    ]);
    return { ...limits, today: today.all };
  }

  async setAskLimits(actor: Actor, name: string, viewer: AppViewer, next: AppAskLimits) {
    await this.known(name, viewer);
    const entry = await this.db.transaction(
      (tx) => writeAskLimitsIn(tx, actor, name, next, { now: this.now() }),
      { behavior: "immediate" },
    );
    if (entry) this.changed();
    return this.asking(name, viewer);
  }

  /** When each version of `name` took over, oldest first. */
  async history(name: string, viewer: AppViewer): Promise<AppHistory> {
    await this.known(name, viewer);
    const rows = await this.db
      .select({
        id: appVersion.id,
        sourceInstallationId: appVersion.sourceInstallationId,
        backendInstallationId: appVersion.backendInstallationId,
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
      sourceInstallationId: row.sourceInstallationId,
      backendInstallationId: row.backendInstallationId,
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

  /** The font families the page of a version sets text in: an app built from the kit uses three. */
  async fonts(row: VersionRow): Promise<PageFontFamily[]> {
    const index = row.files["index.html"];
    const page = row.files[PAGE_STYLES] && index ? await this.file(index.hash) : null;
    return page ? pageFonts(page.toString("utf8")) : ["Inter", "Roundo", "Geist Mono"];
  }

  /** The digest of the server part each app's Hermes plugin was last seen running. */
  private readonly running = new Map<string, string>();

  /**
   * Publishes the app `from` names: its manifest and its build, or its one page with the files
   * beside it, become the app's next version. The same manifest and build as the current version add nothing. `callable` names the actions
   * an app may run, which the manifest's `actions` are checked against. A publish that changes the
   * server part needs an owner, and Hermes runs the new part before the version is kept. A new app
   * is open to the person the call is for and nobody else; a name once taken stays its person's,
   * because its records do.
   */
  async publish(
    source: CompanySource,
    actor: Actor,
    from: AppSource,
    callable: readonly string[],
    viewer: AppViewer,
    home?: string,
  ): Promise<{ app: AppSummary; changed: boolean }> {
    const { page, manifest, built, server, bot, selected, main } = await publication(
      source,
      actor,
      viewer,
      from,
      home,
    );
    const folderPath = "page" in from ? from.page : from.folder;
    const mayPublish = async (db: Pick<Database, "select">) => {
      const audience = await readAudience(db, manifest.name);
      const latest = await latestRow(db, manifest.name);
      if (!latest) return;
      if (publishes(audience, viewer)) {
        // Two pages of one file name are two apps, and the second must not replace the first.
        if (
          page?.derived &&
          (latest.folder !== folderPath || latest.sourceInstallationId !== selected)
        )
          throw new AppRefused(
            `The name ${manifest.name} is taken by the app published from ${latest.folder}. Give this page a "name" of its own in its novogent-app block, or that name to replace the app.`,
          );
        return;
      }
      throw new AppNotTheirs(
        opens(audience, viewer)
          ? "Only the person this app belongs to, or an owner, publishes a new version of it."
          : `The name ${manifest.name} belongs to an app that is not open to this person. Choose another name.`,
      );
    };
    await mayPublish(this.db);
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
    if (page) files[PAGE_STYLES] = keep(PAGE_STYLES, Buffer.from(await pageStyles(index)));
    const backend: Record<string, StoredAppFile> = {};
    for (const file of server) backend[file.path] = keep(file.path, file.bytes);
    const current = await this.current(manifest.name);
    const digest = backendDigest(backend);
    const newBackend = digest !== backendDigest(current?.backend ?? {});
    if (newBackend && !viewer.owner)
      throw new AppNeedsOwner(
        "Only an owner's own message publishes or changes an app's server part, since Hermes runs its code. " +
          "Ask an owner to ask you for it, or publish the app without the change to its backend folder.",
      );
    // Hermes changes first: a refusal leaves the current version as it is, and a version kept
    // after Hermes took the part is brought in line again by the next call.
    if (newBackend) {
      if (server.length) await requireHost(source, actor, main);
      const hub = await source.hermes();
      if (installationOf(hub) !== main) throw new ORPCError("SERVICE_UNAVAILABLE");
      if (server.length) await this.install(hub, manifest.name, manifest.title, digest, server);
      else await this.uninstall(hub, manifest.name);
    }
    const content: VersionContent = {
      title: manifest.title,
      description: manifest.description,
      icon: iconFound ? manifest.icon : FALLBACK_ICON,
      pages: manifest.pages,
      bot,
      sourceInstallationId: selected,
      backendInstallationId: server.length ? main : null,
      folder: folderPath,
      actions: manifest.actions,
      network: manifest.network,
      ask: manifest.ask,
      collections: Object.fromEntries(
        Object.entries(manifest.collections).map(([name, collection]) => [
          name,
          {
            schema: collection.schema ?? null,
            ...(collection.access === "shared" ? {} : { access: collection.access }),
          },
        ]),
      ),
      files,
      backend,
      publisherId: viewer.userId,
      publisherUnattended: viewer.unattended === true,
      problems: [
        ...(await this.leftBehind(manifest)),
        ...(page
          ? [
              ...pageProblems(index, new Set(built.map(({ path }) => path)), manifest.network).map(
                (message) => ({ file: folderPath, message }),
              ),
              ...buildProblems(manifest, "", iconFound ? manifest.icon : null, callable).map(
                ({ message }) => ({ file: folderPath, message }),
              ),
            ]
          : buildProblems(manifest, index, iconFound ? manifest.icon : null, callable)),
      ],
    };
    const entry = await this.db.transaction(
      async (tx) => {
        await mayPublish(tx);
        const latest = await latestRow(tx, manifest.name);
        if ((latest && !latest.removed ? latest.id : undefined) !== current?.id)
          throw new ORPCError("CONFLICT");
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
        const written = await writeAppIn(tx, actor, manifest.name, content, { now: this.now() });
        if (!latest)
          await writeAudienceIn(
            tx,
            actor,
            manifest.name,
            { person: viewer.userId, everyone: false, people: [] },
            { partOf: written, now: this.now() },
          );
        return written;
      },
      { behavior: "immediate" },
    );
    if (entry) this.changed();
    const row = await this.current(manifest.name);
    if (!row) throw new AppNotFound(manifest.name);
    const audience = await readAudience(this.db, manifest.name);
    const names = await this.people([row], [audience.person]);
    return {
      app: summaryOf(row, this.byOf(row, names), audience, viewer, names),
      changed: entry !== null,
    };
  }

  /** Puts version `id` of `name` back as its newest version, under the rules of a publish. */
  async restore(
    source: CompanySource,
    actor: Actor,
    name: string,
    id: string,
    viewer: AppViewer,
  ): Promise<{ app: AppSummary; changed: boolean }> {
    const { row: current } = await this.known(name, viewer, publishes);
    const back = await this.earlier(name, id);
    const digest = backendDigest(back.backend);
    if (digest !== backendDigest(current.backend)) {
      if (!viewer.owner)
        throw new AppNeedsOwner(
          "That version has another server part, and Hermes runs its code, so only an owner puts it back.",
        );
      const main = (await companyHomes(source.db)).find((row) => row.primary);
      const hub = await source.hermes();
      if (!main || installationOf(hub) !== main.id) throw new ORPCError("SERVICE_UNAVAILABLE");
      const files = await this.storedBackend(back);
      if (files.length) await requireHost(source, actor, main.id);
      if (files.length) await this.install(hub, name, back.title, digest, files);
      else await this.uninstall(hub, name);
    }
    const entry = await this.db.transaction(
      async (tx) => {
        if (!publishes(await readAudience(tx, name), viewer)) throw new AppNotFound(name);
        if ((await latestRow(tx, name))?.id !== current.id) throw new ORPCError("CONFLICT");
        return writeAppIn(tx, actor, name, back, { now: this.now() });
      },
      { behavior: "immediate" },
    );
    if (entry) this.changed();
    return { app: await this.summary(name, viewer), changed: entry !== null };
  }

  /** The stored files of a version's server part. */
  private storedBackend(row: VersionRow): Promise<{ path: string; bytes: Buffer }[]> {
    return Promise.all(
      Object.entries(row.backend).map(async ([path, file]) => {
        const bytes = await this.file(file.hash);
        if (!bytes) throw new Error(`the stored copy of ${path} is missing`);
        return { path, bytes };
      }),
    );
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
    try {
      if (!row || Object.keys(row.backend).length === 0) {
        await this.uninstall(hub, name);
        return;
      }
      const digest = backendDigest(row.backend);
      if ((await appBackends.runningAppBackend(hub, name)) === digest) {
        this.running.set(name, digest);
        return;
      }
      await this.install(hub, name, row.title, digest, await this.storedBackend(row));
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
    expectedVersion?: string,
  ): Promise<{ status: number; body: unknown }> {
    const row = await this.current(name);
    if (!row) throw new AppNotFound(name);
    if (expectedVersion !== undefined && row.id !== expectedVersion)
      throw new ORPCError("FORBIDDEN");
    if (Object.keys(row.backend).length === 0) throw new AppHasNoBackend(name);
    if (row.backendInstallationId !== installationOf(hub))
      throw new ORPCError("SERVICE_UNAVAILABLE");
    if (this.running.get(name) !== backendDigest(row.backend)) await this.syncBackend(hub, name);
    if (
      this.running.get(name) !== backendDigest(row.backend) ||
      (await this.current(name))?.id !== row.id
    )
      throw new ORPCError("SERVICE_UNAVAILABLE");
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
  async remove(hub: HermesHub, actor: Actor, name: string, viewer: AppViewer): Promise<void> {
    const { row } = await this.known(name, viewer, decides);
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
  async problems(name: string, viewer: AppViewer): Promise<AppProblem[]> {
    const row = await this.opened(name, viewer);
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

  private readonly recordListeners = new Set<(place: AppCollection) => void>();

  /** Called with the collection each time one of an app's records is written or removed. */
  followRecords(listener: (place: AppCollection) => void): () => void {
    this.recordListeners.add(listener);
    return () => this.recordListeners.delete(listener);
  }

  recordChanged({ app, collection, access, personId }: AppCollection): void {
    for (const listener of this.recordListeners) listener({ app, collection, access, personId });
  }
}

/** One collection of one app, as the access of its rows and the person they belong to keep it. */
export interface AppCollection {
  app: string;
  collection: string;
  access: StoredCollectionAccess;
  /** Whose rows; empty for the ones a shared collection keeps. */
  personId: string;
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
