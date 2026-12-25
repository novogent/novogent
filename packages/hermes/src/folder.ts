import { createHash } from "node:crypto";
import { open as openFile, readdir, readFile, realpath, rm, stat } from "node:fs/promises";
import { dirname, extname, join, resolve, sep } from "node:path";

import { z } from "zod";

import { HermesApiError, type HermesApi } from "./api";
import { MAX_PREVIEW_BYTES } from "./deliverables";
import { protectedPath } from "./file-roots";
import { writeInOrder } from "./file-writes";
import { withPictures } from "./page-pictures";

// The company's working folder through Hermes. Hermes's managed-files routes (`/api/files*`) list,
// make folders and read files up to 100 MB inside the folder `HERMES_DASHBOARD_FILES_ROOT` names,
// which the API host gets from the server. Novogent's plugin adds what they lack under
// /api/plugins/novogent/files: move, the trash, search, a filtered list of every file under a
// folder, how many entries a listing's folders hold, history, the resumable upload and reads of any
// size. Every path here is relative to the folder, written with "/".

type Api = Pick<HermesApi, "request" | "fetch">;
type TextApi = Pick<HermesApi, "request" | "filesRoot">;

const PLUGIN = "/api/plugins/novogent/files";

/** The largest file the resumable upload takes (plan section 7). */
export const MAX_UPLOAD_BYTES = 300 * 1024 * 1024;
/** The most one upload chunk may carry. */
export const MAX_CHUNK_BYTES = 16 * 1024 * 1024;

/** One entry of the working folder. */
export interface FolderEntry {
  /** Relative to the working folder, "/"-separated; "" is the folder itself. */
  path: string;
  name: string;
  folder: boolean;
  /** Bytes; null for a folder. */
  size: number | null;
  /** Last change (ms); null when Hermes could not read it. */
  at: number | null;
  /**
   * How many entries a folder holds directly, as its own listing shows them; null for a file and
   * wherever no listing counted them.
   */
  items: number | null;
}

/** The server runs Hermes without a working folder, so there are no company files to show. */
export class FolderUnavailable extends Error {
  override name = "FolderUnavailable";
}

/** Hermes refused a folder call: `outside` the folder, `missing`, `taken`, `name` not allowed, `too-large`, `incomplete`. */
export class FolderRefused extends Error {
  override name = "FolderRefused";
  constructor(
    readonly reason: "outside" | "missing" | "taken" | "name" | "too-large" | "incomplete",
    readonly offset?: number,
  ) {
    super(`Hermes refused the folder call (${reason})`);
  }
}

/** Hermes's answers as the refusals a caller acts on; anything else is a failure. */
async function folderCall<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (!(error instanceof HermesApiError)) throw error;
    if (error.status === 503) throw new FolderUnavailable("Hermes has no working folder");
    if (error.status === 404) throw new FolderRefused("missing");
    if (error.status === 413) throw new FolderRefused("too-large");
    if (error.status === 409) {
      const offset = z
        .object({ detail: z.object({ offset: z.number().int().min(0) }) })
        .safeParse(error.detail);
      throw offset.success
        ? new FolderRefused("incomplete", offset.data.detail.offset)
        : new FolderRefused("taken");
    }
    if (error.status === 403) {
      const detail = typeof error.detail === "object" && error.detail ? error.detail : {};
      const said = "detail" in detail ? String(detail.detail) : "";
      throw new FolderRefused(/not allowed|sensitive/i.test(said) ? "name" : "outside");
    }
    if (error.status === 400 || error.status === 422) throw new FolderRefused("outside");
    throw error;
  }
}

const managedEntrySchema = z
  .object({
    name: z.string(),
    path: z.string(),
    is_directory: z.boolean(),
    size: z.number().nullable(),
    mtime: z.number().nullable(),
    broken_link: z.boolean().optional(),
  })
  .loose();

const listingSchema = z
  .object({ path: z.string(), entries: z.array(managedEntrySchema), root: z.string().nullable() })
  .loose();

const writeSchema = z
  .object({ entry: managedEntrySchema.nullable(), root: z.string().nullable() })
  .loose();

const pluginEntrySchema = z.object({
  path: z.string(),
  name: z.string(),
  folder: z.boolean(),
  size: z.number().nullable(),
  mtime: z.number().nullable(),
});

const toEntry = (entry: z.infer<typeof pluginEntrySchema>): FolderEntry => ({
  path: entry.path === "." ? "" : entry.path,
  name: entry.name,
  folder: entry.folder,
  size: entry.folder ? null : entry.size,
  at: entry.mtime === null ? null : Math.round(entry.mtime * 1000),
  items: null,
});

/** An absolute path Hermes answered with, as a path inside `root`; null outside it. */
function inside(root: string, absolute: string): string | null {
  const base = root.replace(/\/+$/, "");
  if (absolute === base) return "";
  return absolute.startsWith(`${base}/`) ? absolute.slice(base.length + 1) : null;
}

/**
 * What a folder holds, folders first, each folder with how many entries it holds. Hermes's listing
 * carries no such count, so the plugin counts every folder of the listing in one call beside it; a
 * listing whose count failed still lists, its folders uncounted.
 */
export async function list(api: Api, path: string): Promise<FolderEntry[]> {
  const [entries, counted] = await Promise.all([
    listed(api, path),
    folderCall(() =>
      api.request("GET", `${PLUGIN}/counts`, {
        query: { path },
        schema: z.object({ counts: z.record(z.string(), z.number().int().min(0)) }),
      }),
    ).catch(() => null),
  ]);
  const counts = new Map(Object.entries(counted?.counts ?? {}));
  return entries.map((entry) =>
    entry.folder ? { ...entry, items: counts.get(entry.name) ?? null } : entry,
  );
}

/**
 * A folder's entries from Hermes's managed-files listing. Hermes refuses a whole folder that holds
 * one link leading out of the working folder; the plugin then lists it without that link, and
 * refuses it too when the folder itself is outside.
 */
async function listed(api: Api, path: string): Promise<FolderEntry[]> {
  let answer: z.infer<typeof listingSchema>;
  try {
    answer = await folderCall(() =>
      api.request("GET", "/api/files", { query: { path: path || "." }, schema: listingSchema }),
    );
  } catch (error) {
    if (!(error instanceof FolderRefused) || error.reason !== "outside") throw error;
    const listed = await folderCall(() =>
      api.request("GET", `${PLUGIN}/list`, {
        query: { path },
        schema: z.object({ entries: z.array(pluginEntrySchema) }),
      }),
    );
    return listed.entries.map(toEntry);
  }
  const root = answer.root;
  if (root === null) throw new FolderUnavailable("Hermes lists files without a working folder");
  return answer.entries.flatMap((entry) => {
    const relative = inside(root, entry.path);
    if (relative === null || entry.broken_link) return [];
    return [
      toEntry({
        path: relative,
        name: entry.name,
        folder: entry.is_directory,
        size: entry.size,
        mtime: entry.mtime,
      }),
    ];
  });
}

/** Makes a folder (and any folder above it that is missing). */
export async function makeFolder(api: Api, path: string): Promise<FolderEntry> {
  const answer = await folderCall(() =>
    api.request("POST", "/api/files/mkdir", { body: { path }, schema: writeSchema }),
  );
  if (answer.root === null) throw new FolderUnavailable("Hermes writes without a working folder");
  const relative = answer.entry ? inside(answer.root, answer.entry.path) : null;
  if (!answer.entry || relative === null) throw new FolderRefused("outside");
  return toEntry({
    path: relative,
    name: answer.entry.name,
    folder: true,
    size: null,
    mtime: answer.entry.mtime,
  });
}

const entryAnswer = z.object({ entry: pluginEntrySchema });

/** Moves or renames an entry; refused when something already has the new name. */
export async function move(api: Api, from: string, to: string): Promise<FolderEntry> {
  const answer = await folderCall(() =>
    api.request("POST", `${PLUGIN}/move`, { body: { from, to }, schema: entryAnswer }),
  );
  return toEntry(answer.entry);
}

/** Moves an entry into the trash, kept 30 days; resolves to the id that brings it back. */
export async function trash(api: Api, path: string): Promise<string> {
  const answer = await folderCall(() =>
    api.request("POST", `${PLUGIN}/trash`, {
      body: { path },
      schema: z.object({ id: z.string().regex(/^[0-9a-f]{24}$/) }),
    }),
  );
  return answer.id;
}

/** Brings a trashed entry back where it was, under a free name when that place is taken. */
export async function restore(api: Api, id: string): Promise<FolderEntry> {
  const answer = await folderCall(() =>
    api.request("POST", `${PLUGIN}/restore`, { body: { id }, schema: entryAnswer }),
  );
  return toEntry(answer.entry);
}

/** Where a content search found its words in a file: the first matching line. */
export interface FolderMatch {
  line: number;
  text: string;
}

const matchSchema = z.object({ line: z.number().int().min(1), text: z.string().max(400) });

/**
 * Entries under the folder `under` whose name holds every word of `query`, or with `inside`, text
 * files holding the whole query in one line, each with that line; at most 200.
 */
export async function search(
  api: Api,
  query: string,
  inside = false,
  under = "",
): Promise<{ entries: (FolderEntry & { match?: FolderMatch })[]; truncated: boolean }> {
  const answer = await folderCall(() =>
    api.request("GET", `${PLUGIN}/search`, {
      query: { q: query, ...(inside ? { inside: true } : {}), ...(under ? { under } : {}) },
      schema: z.object({
        entries: z.array(pluginEntrySchema.extend({ match: matchSchema.optional() })),
        truncated: z.boolean(),
      }),
      timeoutMs: 60_000,
    }),
  );
  return {
    entries: answer.entries.map(({ match, ...entry }) => ({
      ...toEntry(entry),
      ...(match ? { match } : {}),
    })),
    truncated: answer.truncated,
  };
}

/** What `find` keeps of the files under a folder, and in which order. */
export interface FindFilter {
  /** The folder whose files, at any depth, are listed; "" is the working folder. */
  under: string;
  /** Only these extensions (lower case, no dot); empty takes every one. */
  extensions?: readonly string[];
  /** None of these extensions. */
  skipExtensions?: readonly string[];
  /** Changed at or after this time (ms). */
  since?: number;
  /** Every word in the name. */
  query?: string;
  sort: "recent" | "name" | "size";
  limit: number;
}

/**
 * Every file at any depth under a folder that passes the filter, in its order, at most `limit`
 * (500 at most); `total` counts the matches the walk saw and `truncated` says it stopped early.
 */
export async function find(
  api: Api,
  filter: FindFilter,
): Promise<{ entries: FolderEntry[]; total: number; truncated: boolean }> {
  const answer = await folderCall(() =>
    api.request("GET", `${PLUGIN}/find`, {
      query: {
        under: filter.under,
        sort: filter.sort,
        limit: filter.limit,
        ...(filter.extensions?.length ? { exts: filter.extensions.join(",") } : {}),
        ...(filter.skipExtensions?.length ? { skip_exts: filter.skipExtensions.join(",") } : {}),
        ...(filter.since ? { since: filter.since / 1000 } : {}),
        ...(filter.query ? { q: filter.query } : {}),
      },
      schema: z.object({
        entries: z.array(pluginEntrySchema),
        total: z.number().int().min(0),
        truncated: z.boolean(),
      }),
      timeoutMs: 60_000,
    }),
  );
  return { entries: answer.entries.map(toEntry), total: answer.total, truncated: answer.truncated };
}

/** A file of the working folder as the absolute path Hermes's text routes take. */
function textTarget(api: Pick<HermesApi, "filesRoot">, path: string): string {
  const root = api.filesRoot;
  if (!root) throw new FolderUnavailable("Hermes has no working folder");
  const parts = path.split("/").filter((part) => part && part !== ".");
  const name = parts.at(-1);
  if (
    !name ||
    path.startsWith("/") ||
    path.includes("\\") ||
    path.includes("\0") ||
    parts.includes("..")
  )
    throw new FolderRefused("outside");
  if (protectedPath(parts)) throw new FolderRefused("name");
  return resolve(root, ...parts);
}

/**
 * Where a file of the working folder is on the server's own disk, links resolved; refused when it
 * is missing or resolves outside the folder. A desktop app on this computer opens it there.
 */
export async function locate(api: Pick<HermesApi, "filesRoot">, path: string): Promise<string> {
  const target = textTarget(api, path);
  const root = await realpath(api.filesRoot ?? "").catch(() => null);
  if (!root) throw new FolderUnavailable("The working folder does not exist");
  const real = await realpath(target).catch(() => {
    throw new FolderRefused("missing");
  });
  if (!real.startsWith(root + sep)) throw new FolderRefused("outside");
  if (protectedPath(real.slice(root.length + 1).split(sep))) throw new FolderRefused("name");
  return real;
}

/** When a file of the working folder last changed (ms) and its size, as the disk has it now. */
export async function versionOnDisk(
  api: Pick<HermesApi, "filesRoot">,
  path: string,
): Promise<{ at: number; size: number }> {
  const info = await stat(await locate(api, path));
  if (!info.isFile()) throw new FolderRefused("missing");
  return { at: Math.round(info.mtimeMs), size: info.size };
}

/**
 * Deletes a file of the working folder for good, past the trash: a recording can show what nobody
 * should find in it for another 30 days.
 */
export async function erase(api: Pick<HermesApi, "filesRoot">, path: string): Promise<void> {
  const real = await locate(api, path);
  if (!(await stat(real)).isFile()) throw new FolderRefused("missing");
  await rm(real);
}

/** How much one read of a folder's files may take, so a stray build cannot fill the database. */
export interface TreeLimits {
  files: number;
  fileBytes: number;
  totalBytes: number;
}

/** One file of a folder read whole, by its path inside that folder. */
export interface TreeFile {
  path: string;
  bytes: Buffer;
}

/**
 * Every file under a folder of the working folder, read from the server's own disk: an app's built
 * pages (ADR-028). Hidden names (`.git`, an env file) are left out and a link is followed only to a
 * file inside the working folder. `missing` for no such folder, `too-large` past `limits`.
 */
export async function readTree(
  api: Pick<HermesApi, "filesRoot">,
  path: string,
  limits: TreeLimits,
): Promise<TreeFile[]> {
  const top = await locate(api, path);
  const root = await realpath(api.filesRoot ?? "");
  if (!(await stat(top)).isDirectory()) throw new FolderRefused("missing");
  const files: TreeFile[] = [];
  let total = 0;
  const walk = async (folder: string, prefix: string): Promise<void> => {
    for (const entry of await readdir(folder, { withFileTypes: true })) {
      if (entry.name.startsWith(".")) continue;
      const at = join(folder, entry.name);
      const real = await realpath(at).catch(() => null);
      if (!real?.startsWith(root + sep)) continue;
      const kind = await stat(real);
      const named = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (kind.isDirectory()) {
        if (entry.isSymbolicLink()) continue;
        await walk(real, named);
        continue;
      }
      if (!kind.isFile()) continue;
      total += kind.size;
      if (files.length >= limits.files || kind.size > limits.fileBytes || total > limits.totalBytes)
        throw new FolderRefused("too-large");
      files.push({ path: named, bytes: await readFile(real) });
    }
  };
  await walk(top, "");
  return files;
}

/** A small file of the working folder read whole, such as a manifest; `too-large` past `max` bytes. */
export async function readSmall(
  api: Pick<HermesApi, "filesRoot">,
  path: string,
  max: number,
): Promise<Buffer> {
  const real = await locate(api, path);
  const info = await stat(real);
  if (!info.isFile()) throw new FolderRefused("missing");
  if (info.size > max) throw new FolderRefused("too-large");
  return readFile(real);
}

/**
 * A web page of the working folder as the Files page draws it: its text, with the pictures it
 * names from the folder put in (`withPictures`). A page over `MAX_PREVIEW_BYTES` is `too-large`.
 */
export async function readPage(api: Pick<HermesApi, "filesRoot">, path: string): Promise<string> {
  if (![".html", ".htm"].includes(extname(path).toLowerCase())) throw new FolderRefused("name");
  const real = await locate(api, path);
  const root = await realpath(api.filesRoot ?? "");
  const inFolder = async (named: string) => {
    const picture = await realpath(named).catch(() => null);
    if (!picture?.startsWith(root + sep)) return null;
    const parts = picture.slice(root.length + 1).split(sep);
    return protectedPath(parts) ? null : picture;
  };
  const file = await openFile(real, "r");
  try {
    const info = await file.stat();
    if (!info.isFile()) throw new FolderRefused("missing");
    if (info.size > MAX_PREVIEW_BYTES) throw new FolderRefused("too-large");
    return await withPictures(await file.readFile("utf8"), dirname(real), inFolder);
  } finally {
    await file.close();
  }
}

const textAnswer = z.object({
  binary: z.boolean(),
  byteSize: z.number(),
  text: z.string(),
  truncated: z.boolean(),
});

/** A text file as the editor opens it; `version` names this content for a save to check against. */
export interface TextFile {
  text: string;
  version: string;
  /** False for a binary file or one larger than Hermes's text read returns whole. */
  editable: boolean;
}

const versionOf = (target: string, text: string) =>
  createHash("sha256").update(target).update("\0").update(text).digest("hex").slice(0, 32);

/** Reads a file whole through Hermes's text read (512 KB at most). */
export async function readText(api: TextApi, path: string): Promise<TextFile> {
  const target = await locate(api, path);
  const answer = await folderCall(() =>
    api.request("GET", "/api/fs/read-text", { query: { path: target }, schema: textAnswer }),
  );
  return {
    text: answer.text,
    version: versionOf(target, answer.text),
    editable: !answer.binary && !answer.truncated,
  };
}

/** The file changed since the editor opened it, so a save would lose someone's words. */
export class TextChanged extends Error {
  override name = "TextChanged";
}

/**
 * Saves `text` over a file through Hermes's text write, which replaces it atomically, after
 * checking it still holds the content `version` names. Returns the new content's version.
 */
export async function writeText(
  api: TextApi,
  path: string,
  text: string,
  version: string,
): Promise<string> {
  const target = await locate(api, path);
  return writeInOrder(target, async () => {
    const now = await readText(api, path);
    if (!now.editable) throw new FolderRefused("too-large");
    if (now.version !== version || (await locate(api, path)) !== target)
      throw new TextChanged("The file changed since it was opened");
    await folderCall(() =>
      api.request("POST", "/api/fs/write-text", {
        body: { path: target, content: text },
        schema: z.object({ ok: z.literal(true) }).loose(),
      }),
    );
    return versionOf(target, text);
  });
}

/** What a download of picked entries as one zip would hold. */
export interface ArchiveMeasure {
  files: number;
  bytes: number;
  /** Entries that stay out: hidden ones, what tools installed and links that lead elsewhere. */
  leftOut: number;
  /** Over the 2,000 files or 500 MB one download holds. */
  tooLarge: boolean;
}

/** Counts what a download of `paths` as one zip would hold. */
export function measureArchive(api: Api, paths: readonly string[]): Promise<ArchiveMeasure> {
  return folderCall(() =>
    api.request("POST", `${PLUGIN}/archive/measure`, {
      body: { paths },
      schema: z.object({
        files: z.number().int().min(0),
        bytes: z.number().min(0),
        leftOut: z.number().int().min(0),
        tooLarge: z.boolean(),
      }),
      timeoutMs: 90_000,
    }),
  );
}

/** The entries `paths` name as one zip, streamed while the plugin writes it. */
export function openArchive(
  api: Api,
  paths: readonly string[],
  signal?: AbortSignal,
): Promise<Response> {
  return folderCall(() =>
    api.fetch("POST", `${PLUGIN}/archive`, {
      body: JSON.stringify({ paths }),
      headers: { "content-type": "application/json" },
      timeoutMs: ARCHIVE_TIMEOUT_MS,
      signal,
    }),
  );
}

const ARCHIVE_TIMEOUT_MS = 30 * 60_000;

/** Why a zip was not unpacked; nothing of it stays. */
export const UNPACK_REFUSALS = ["too-large", "outside", "locked", "broken", "failed"] as const;
export type UnpackRefusal = (typeof UNPACK_REFUSALS)[number];

/** How unpacking a zip stands: files done, then the new folder or the reason there is none. */
export type UnpackEvent =
  | { type: "progress"; done: number; total: number }
  | { type: "done"; entry: FolderEntry; leftOut: number }
  | { type: "refused"; reason: UnpackRefusal };

const unpackLine = z.union([
  z.object({ entry: pluginEntrySchema, leftOut: z.number().int().min(0) }),
  z.object({ refused: z.enum(UNPACK_REFUSALS) }),
  z.object({ done: z.number().int().min(0), total: z.number().int().min(0) }),
]);

/**
 * Unpacks a zip into a new folder of its name beside it. `language` is the person's, which older
 * archives' names are read by. Leaving it early removes what was written.
 */
export async function* unpackArchive(
  api: Api,
  path: string,
  language: string,
  signal?: AbortSignal,
): AsyncGenerator<UnpackEvent> {
  const left = new AbortController();
  const answer = await folderCall(() =>
    api.fetch("POST", `${PLUGIN}/unpack`, {
      body: JSON.stringify({ path, language }),
      headers: { "content-type": "application/json" },
      timeoutMs: ARCHIVE_TIMEOUT_MS,
      signal: signal ? AbortSignal.any([signal, left.signal]) : left.signal,
    }),
  );
  try {
    const decoder = new TextDecoder();
    let rest = "";
    for await (const piece of answer.body ?? []) {
      const lines = (rest + decoder.decode(piece, { stream: true })).split("\n");
      rest = lines.pop() ?? "";
      for (const line of lines) {
        const said = unpackLine.parse(JSON.parse(line));
        if ("entry" in said) {
          yield { type: "done", entry: toEntry(said.entry), leftOut: said.leftOut };
          return;
        }
        if ("refused" in said) {
          yield { type: "refused", reason: said.refused };
          return;
        }
        yield { type: "progress", done: said.done, total: said.total };
      }
    }
    yield { type: "refused", reason: "failed" };
  } finally {
    left.abort();
  }
}

export interface FolderCommit {
  hash: string;
  /** ms */
  at: number;
  author: string;
  subject: string;
}

/** The commits that changed an entry, newest first; `repository` is false outside a git repository. */
export async function history(
  api: Api,
  path: string,
): Promise<{ repository: boolean; commits: FolderCommit[] }> {
  const answer = await folderCall(() =>
    api.request("GET", `${PLUGIN}/history`, {
      query: { path },
      schema: z.object({
        repository: z.boolean(),
        commits: z.array(
          z.object({
            hash: z.string().regex(/^[0-9a-f]{7,64}$/),
            at: z.number(),
            author: z.string(),
            subject: z.string(),
          }),
        ),
      }),
    }),
  );
  return {
    repository: answer.repository,
    commits: answer.commits.map((commit) => ({ ...commit, at: commit.at * 1000 })),
  };
}

/** Where a resumable upload stands. */
export interface UploadProgress {
  id: string;
  path: string;
  size: number;
  offset: number;
}

const uploadIdSchema = z.string().regex(/^[0-9a-f]{24}$/);
const progressSchema = z.object({
  id: uploadIdSchema,
  path: z.string(),
  size: z.number().int().min(0),
  offset: z.number().int().min(0),
});

/** Starts an upload of `size` bytes that lands at `path` once complete. */
export function startUpload(api: Api, path: string, size: number): Promise<UploadProgress> {
  return folderCall(() =>
    api.request("POST", `${PLUGIN}/uploads`, { body: { path, size }, schema: progressSchema }),
  );
}

export function uploadProgress(api: Api, id: string): Promise<UploadProgress> {
  return folderCall(() =>
    api.request("GET", `${PLUGIN}/uploads/${uploadIdSchema.parse(id)}`, {
      schema: progressSchema,
    }),
  );
}

/**
 * Appends `bytes` at `offset`. When the upload stands elsewhere (a chunk that arrived twice, or a
 * part of one that was cut off), the refusal's `offset` says where to go on from.
 */
export async function uploadChunk(
  api: Api,
  id: string,
  offset: number,
  bytes: Uint8Array<ArrayBuffer>,
): Promise<UploadProgress> {
  return folderCall(async () => {
    const response = await api.fetch("PUT", `${PLUGIN}/uploads/${uploadIdSchema.parse(id)}`, {
      query: { offset },
      body: bytes,
      headers: { "content-type": "application/octet-stream" },
      timeoutMs: 120_000,
    });
    return progressSchema.parse(await response.json());
  });
}

/** Puts a complete upload in its folder, under a free name when its own is taken. */
export async function finishUpload(api: Api, id: string): Promise<FolderEntry> {
  try {
    const answer = await folderCall(() =>
      api.request("POST", `${PLUGIN}/uploads/${uploadIdSchema.parse(id)}/finish`, {
        schema: entryAnswer,
        timeoutMs: 120_000,
      }),
    );
    return toEntry(answer.entry);
  } catch (error) {
    // The only conflict a finish meets is bytes still missing; a taken name gets a free one.
    if (error instanceof FolderRefused && error.reason === "taken")
      throw new FolderRefused("incomplete");
    throw error;
  }
}

export async function cancelUpload(api: Api, id: string): Promise<void> {
  await folderCall(() =>
    api.request("DELETE", `${PLUGIN}/uploads/${uploadIdSchema.parse(id)}`, {
      schema: z.object({ ok: z.literal(true) }),
    }),
  );
}

/**
 * Writes `bytes` as a new file at `path` through the resumable upload, making its folder first; it
 * lands under a free name (`name (2).ext`) when its own is taken, as the entry says.
 */
export async function save(
  api: Api,
  path: string,
  bytes: Uint8Array<ArrayBuffer>,
): Promise<FolderEntry> {
  const parent = path.slice(0, Math.max(0, path.lastIndexOf("/")));
  if (parent) await makeFolder(api, parent);
  const upload = await startUpload(api, path, bytes.byteLength);
  try {
    for (let offset = 0; offset < bytes.byteLength; offset += MAX_CHUNK_BYTES) {
      await uploadChunk(api, upload.id, offset, bytes.subarray(offset, offset + MAX_CHUNK_BYTES));
    }
    return await finishUpload(api, upload.id);
  } catch (error) {
    await cancelUpload(api, upload.id).catch(() => undefined);
    throw error;
  }
}

/**
 * `save`, except that a file already there with this content, under the name or a numbered one of
 * it, is the one: a file sent again because its answer was lost lands once. Two sends of one name
 * go in order, since the first may still be landing when the second comes.
 */
export async function saveOnce(
  api: Api & Pick<HermesApi, "filesRoot">,
  path: string,
  bytes: Uint8Array<ArrayBuffer>,
): Promise<FolderEntry> {
  const parent = path.slice(0, Math.max(0, path.lastIndexOf("/")));
  const name = path.slice(path.lastIndexOf("/") + 1);
  const end = extname(name);
  const stem = name.slice(0, name.length - end.length);
  const isNamed = (other: string) =>
    other === name ||
    (other.startsWith(`${stem} (`) &&
      other.endsWith(`)${end}`) &&
      /^\d+$/.test(other.slice(stem.length + 2, other.length - end.length - 1)));
  return writeInOrder(`${api.filesRoot ?? ""}\0${path}`, async () => {
    const there = await listed(api, parent).catch((error: unknown) => {
      if (error instanceof FolderRefused && error.reason === "missing") return [];
      throw error;
    });
    for (const entry of there) {
      if (entry.folder || entry.size !== bytes.byteLength || !isNamed(entry.name)) continue;
      const held = await readSmall(api, entry.path, bytes.byteLength).catch(() => null);
      if (held?.equals(bytes)) return entry;
    }
    return save(api, path, bytes);
  });
}

/**
 * A file's bytes as Hermes serves them, with `range` passed on: Hermes's own download up to its
 * 100 MB cap, the plugin's read above it. The body streams; the caller sets how it is shown.
 */
export async function open(
  api: Api,
  path: string,
  range: string | null,
  signal?: AbortSignal,
): Promise<Response> {
  const headers: Record<string, string> = range ? { range } : {};
  // A body streams for as long as the reader takes; only the wait for its headers is bounded.
  const init = { query: { path }, headers, signal, timeoutMs: 24 * 3600_000 };
  return folderCall(async () => {
    try {
      return await api.fetch("GET", "/api/files/download", init);
    } catch (error) {
      if (!(error instanceof HermesApiError) || error.status !== 413) throw error;
      return api.fetch("GET", `${PLUGIN}/raw`, init);
    }
  });
}
