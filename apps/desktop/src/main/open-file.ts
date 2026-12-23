/**
 * Opens a file of the company's working folder on the person's own computer: with the system's
 * default app, selected in the file manager, or with a program the person picks. When the Novogent
 * server runs on this computer the real file is used, so an edit saves into the company's folder;
 * otherwise the file is read from the server with the person's session and a read-only copy in
 * the temp area is used. Everything Electron does comes in through `OpenFileHost`.
 */
import { execFile, spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { constants } from "node:fs";
import {
  access,
  chmod,
  lstat,
  mkdir,
  open,
  readdir,
  readFile,
  realpath,
  rename,
  rm,
  stat,
  utimes,
  writeFile,
} from "node:fs/promises";
import { homedir } from "node:os";
import { basename, join, posix, win32 } from "node:path";

import type { BrowserWindow, Dialog, Menu, Shell } from "electron";
import { z } from "zod";
import { insideFolder } from "./companies.ts";

import type { OpenFileProblem, OpenFileResult } from "../shared/channels.ts";
import type { Translate } from "./strings.ts";

const PATH_MAX = 4096;

/** A path inside the working folder as the server lists it: "/"-separated and never climbing out. */
export function isFolderFilePath(path: string): boolean {
  if (path === "" || path.startsWith("/") || path.includes("\\") || path.includes("\0")) {
    return false;
  }
  return path.split("/").every((segment) => segment !== "" && segment !== "." && segment !== "..");
}

export const openFileRequestSchema = z.object({
  path: z.string().max(PATH_MAX).refine(isFolderFilePath),
  /** Bytes, as the server listed the file. */
  size: z.number().int().min(0),
  /** Last change in ms, as the server listed it. */
  at: z.number().finite().nullable(),
  /** The file's absolute path on the server's computer, which may be this one. */
  serverPath: z.string().min(1).max(PATH_MAX).nullable(),
  how: z.enum(["open", "reveal", "choose"]),
});
export type OpenFileRequest = z.infer<typeof openFileRequestSchema>;

/**
 * The document types the system's default app may open by itself. A list of what is dangerous is
 * never complete (each program brings types of its own), so a type is here only when its usual
 * apps read it as data. Web pages, macro formats, archives, disk images and names without an
 * extension are left out on purpose; those are shown in their folder instead.
 */
const DOCUMENTS: ReadonlySet<string> = new Set(
  (
    "pdf txt text md markdown csv tsv log json jsonl yaml yml toml ini rtf tex srt vtt ics vcf " +
    "doc docx dotx xls xlsx xltx ppt pptx potx ppsx odt ods odp odg ott ots otp " +
    "pages numbers key epub mobi azw3 djvu xps oxps " +
    "png jpg jpeg jpe gif webp avif bmp tif tiff heic heif ico jxl dng cr2 cr3 nef arw " +
    "psd ai indd sketch fig xd afphoto afdesign afpub drawio vsdx " +
    "mp3 m4a aac wav flac ogg oga opus aif aiff wma mid midi " +
    "mp4 m4v mov webm mkv avi mpg mpeg wmv ogv 3gp"
  ).split(" "),
);

/**
 * Whether the system's default app may open `name`. Windows ignores trailing dots and spaces, so
 * "a.exe." counts as "a.exe".
 */
export function opensAsDocument(name: string): boolean {
  const trimmed = name.replace(/[. ]+$/, "").toLowerCase();
  const dot = trimmed.lastIndexOf(".");
  return dot > 0 && DOCUMENTS.has(trimmed.slice(dot + 1));
}

const NAME_BYTES = 200;
const WINDOWS_DEVICE = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$/i;

function cutToBytes(text: string, bytes: number): string {
  let cut = "";
  let used = 0;
  for (const character of text) {
    used += Buffer.byteLength(character);
    if (used > bytes) break;
    cut += character;
  }
  return cut;
}

/** The last segment of `path` as a file name every file system takes, its extension kept. */
export function localName(path: string): string {
  let name = path
    .slice(path.lastIndexOf("/") + 1)
    // Format characters too: one that reverses the text can disguise the extension.
    .replace(/[\p{Cc}\p{Cf}<>:"/\\|?*]/gu, "")
    .replace(/[. ]+$/, "")
    .trimStart();
  if (name === "") return "file";
  if (WINDOWS_DEVICE.test(name)) name = `_${name}`;
  if (Buffer.byteLength(name) < NAME_BYTES) return name;
  const dot = name.lastIndexOf(".");
  const extension = dot > 0 && Buffer.byteLength(name.slice(dot)) <= 32 ? name.slice(dot) : "";
  const stem = extension ? name.slice(0, dot) : name;
  return `${cutToBytes(stem, NAME_BYTES - 1 - Buffer.byteLength(extension))}${extension}`;
}

/**
 * Names the copy of one version of one file: a changed file gets a new copy. `marked` keeps a copy
 * without the system's download mark, left by an older app in the temp area, from being used.
 */
export function copyKey(
  server: string,
  request: Pick<OpenFileRequest, "path" | "size" | "at">,
): string {
  return createHash("sha256")
    .update(
      JSON.stringify(["marked", new URL(server).origin, request.path, request.size, request.at]),
    )
    .digest("hex")
    .slice(0, 16);
}

/**
 * `serverPath` as a path this computer could hold, or null. Windows takes a drive path only: a
 * network path would make the system sign in to whatever host the path names.
 */
export function localCandidate(
  serverPath: string | null,
  platform: NodeJS.Platform,
): string | null {
  if (serverPath === null || serverPath.includes("\0")) return null;
  if (platform === "win32") {
    return /^[a-z]:[\\/]/i.test(serverPath) ? win32.normalize(serverPath) : null;
  }
  return serverPath.startsWith("/") ? posix.normalize(serverPath) : null;
}

export interface FileFacts {
  file: boolean;
  size: number;
  mtimeMs: number;
}

const SAME_CHANGE_MS = 2_000;

/** Whether the file found here is the one the server listed: a regular file of that size and time. */
export function isSameFile(
  facts: FileFacts | null,
  request: Pick<OpenFileRequest, "size" | "at">,
): boolean {
  if (!facts?.file || facts.size !== request.size) return false;
  return request.at === null || Math.abs(facts.mtimeMs - request.at) <= SAME_CHANGE_MS;
}

/** Where the server serves the file from: always the configured origin, never a URL of the page's. */
export function rawFileUrl(server: string, path: string): string {
  return `${new URL(server).origin}/files/raw?path=${encodeURIComponent(path)}`;
}

const COPIES_FOLDER = "Novogent files";
const COPY_KEY = /^[0-9a-f]{16}$/;
const COPY_MAX_AGE_MS = 24 * 60 * 60 * 1000;
/** A download that sends nothing for this long has stalled. */
const STALLED_MS = 30_000;

export const copiesRoot = (temp: string) => join(temp, COPIES_FOLDER);

/** The copies to remove: this module's own folders, last used more than a day ago. */
export function staleCopies(
  entries: readonly { name: string; mtimeMs: number }[],
  now: number,
): string[] {
  return entries
    .filter((entry) => COPY_KEY.test(entry.name) && now - entry.mtimeMs > COPY_MAX_AGE_MS)
    .map((entry) => entry.name);
}

/** Removes copies last used more than 24 hours ago. A copy is read-only, so it is unlocked first. */
export async function removeOldCopies(root: string, now = Date.now()): Promise<void> {
  const names = await readdir(root).catch(() => []);
  const entries: { name: string; mtimeMs: number }[] = [];
  for (const name of names) {
    const facts = await lstat(join(root, name)).catch(() => null);
    if (facts?.isDirectory()) entries.push({ name, mtimeMs: facts.mtimeMs });
  }
  for (const name of staleCopies(entries, now)) {
    const folder = join(root, name);
    for (const file of await readdir(folder).catch(() => [])) {
      await chmod(join(folder, file), 0o600).catch(() => undefined);
    }
    await rm(folder, { recursive: true, force: true }).catch(() => undefined);
  }
}

export type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

// The temp area is shared between accounts on Linux: the folder must be this account's own.
async function ownFolder(root: string): Promise<boolean> {
  await mkdir(root, { recursive: true, mode: 0o700 });
  const facts = await lstat(root);
  if (!facts.isDirectory()) return false;
  return typeof process.getuid !== "function" || facts.uid === process.getuid();
}

async function isRegularFile(path: string): Promise<boolean> {
  const facts = await lstat(path).catch(() => null);
  return facts?.isFile() === true;
}

/** Marks a file as downloaded; false when the system did not take the mark. */
export type Marker = (file: string) => Promise<boolean>;

/**
 * The mark a browser puts on a download, which Gatekeeper, SmartScreen and Office's Protected View
 * read before a file runs or opens. Linux has none. The file must still be writable.
 */
export function downloadMarker(platform: NodeJS.Platform): Marker {
  if (platform === "darwin")
    return async (file) => {
      const at = Math.floor(Date.now() / 1000).toString(16);
      const value = `0081;${at};Novogent;`;
      return (
        (await run("/usr/bin/xattr", ["-w", "com.apple.quarantine", value, file], 10_000)) !== null
      );
    };
  if (platform === "win32")
    return (file) =>
      writeFile(`${file}:Zone.Identifier`, "[ZoneTransfer]\r\nZoneId=3\r\n").then(
        () => true,
        () => false,
      );
  return () => Promise.resolve(true);
}

const downloads = new Map<string, Promise<string | null>>();

/**
 * The read-only copy of the file under `root`, downloaded unless a complete copy of the same
 * version is there. Answers null when the server refuses or the stream breaks, with nothing left,
 * and when the system does not take the download mark for a file that is no plain document.
 */
export function fetchCopy(
  root: string,
  request: Pick<OpenFileRequest, "path" | "size" | "at">,
  server: string,
  fetcher: Fetcher,
  mark: Marker,
): Promise<string | null> {
  const key = copyKey(server, request);
  const destination = join(root, key);
  const running = downloads.get(destination);
  if (running) return running;
  const started = downloadCopy(root, key, request.path, server, fetcher, mark)
    .catch(() => null)
    .finally(() => downloads.delete(destination));
  downloads.set(destination, started);
  return started;
}

async function downloadCopy(
  root: string,
  key: string,
  path: string,
  server: string,
  fetcher: Fetcher,
  mark: Marker,
): Promise<string | null> {
  if (!(await ownFolder(root))) return null;
  const folder = join(root, key);
  const copy = join(folder, localName(path));
  // A copy gets its name only when it is complete, so one that exists is whole.
  if (await isRegularFile(copy)) {
    const now = new Date();
    await utimes(folder, now, now).catch(() => undefined);
    return copy;
  }
  await removeOldCopies(root);
  await mkdir(folder, { recursive: true, mode: 0o700 });
  const part = join(folder, `.${randomUUID()}.part`);
  const stop = new AbortController();
  let stalled: NodeJS.Timeout | undefined;
  const alive = () => {
    clearTimeout(stalled);
    stalled = setTimeout(() => stop.abort(), STALLED_MS);
  };
  try {
    alive();
    const response = await fetcher(rawFileUrl(server, path), {
      credentials: "include",
      redirect: "error",
      signal: stop.signal,
    });
    if (!response.ok || !response.body) throw new Error(`The server answered ${response.status}`);
    const handle = await open(part, "wx", 0o600);
    try {
      const reader = response.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        alive();
        await handle.write(value);
      }
    } finally {
      await handle.close();
    }
    // Before the file turns read-only, which refuses the mark.
    if (!(await mark(part)) && !opensAsDocument(copy)) throw new Error("No download mark");
    await chmod(part, 0o444);
    await rename(part, copy);
    return copy;
  } catch {
    await rm(part, { force: true }).catch(() => undefined);
    await rm(folder, { recursive: true, force: true }).catch(() => undefined);
    return null;
  } finally {
    clearTimeout(stalled);
  }
}

/** One program a Linux desktop registered: the `[Desktop Entry]` group of its `.desktop` file. */
export interface DesktopEntry {
  name: string;
  exec: string;
}

function iniGroups(text: string): Map<string, Map<string, string>> {
  const groups = new Map<string, Map<string, string>>();
  let current: Map<string, string> | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === "" || line.startsWith("#")) continue;
    const header = /^\[(.+)\]$/.exec(line);
    if (header?.[1]) {
      current = groups.get(header[1]) ?? new Map<string, string>();
      groups.set(header[1], current);
      continue;
    }
    const equals = line.indexOf("=");
    if (!current || equals <= 0) continue;
    const key = line.slice(0, equals).trim();
    if (!current.has(key)) current.set(key, line.slice(equals + 1).trim());
  }
  return groups;
}

const STRING_ESCAPES: Record<string, string> = { s: " ", n: "\n", t: "\t", r: "\r", "\\": "\\" };
const unescapeValue = (value: string) =>
  value.replace(/\\([sntr\\])/g, (_match, code: string) => STRING_ESCAPES[code] ?? code);

/**
 * Reads a `.desktop` file: the name in `language` when the entry has one, and the command line.
 * Answers null for what cannot open a file from here: not an application, hidden (the person or
 * a package removed it), no command, or one that needs a terminal.
 */
export function parseDesktopEntry(text: string, language: string): DesktopEntry | null {
  const entry = iniGroups(text).get("Desktop Entry");
  if (!entry || entry.get("Type") !== "Application") return null;
  if (entry.get("Hidden") === "true" || entry.get("Terminal") === "true") return null;
  const exec = unescapeValue(entry.get("Exec") ?? "");
  const lang = language.toLowerCase().split(/[-_]/)[0] ?? "";
  const regional = [...entry.keys()].find((key) => key.toLowerCase().startsWith(`name[${lang}_`));
  const name = unescapeValue(
    entry.get(`Name[${lang}]`) ??
      (regional ? entry.get(regional) : undefined) ??
      entry.get("Name") ??
      "",
  )
    .replace(/\p{Cc}/gu, " ")
    .trim();
  return name === "" || exec.trim() === "" ? null : { name: name.slice(0, 120), exec };
}

/** Splits an `Exec` value into arguments: double quotes group, a backslash inside them escapes. */
export function splitExec(exec: string): string[] | null {
  const args: string[] = [];
  let current: string | null = null;
  let quoted = false;
  for (let index = 0; index < exec.length; index += 1) {
    const character = exec.charAt(index);
    if (quoted) {
      if (character === '"') quoted = false;
      else if (character === "\\" && index + 1 < exec.length) current += exec.charAt((index += 1));
      else current += character;
    } else if (character === '"') {
      quoted = true;
      current ??= "";
    } else if (character === " " || character === "\t") {
      if (current !== null) args.push(current);
      current = null;
    } else {
      current = (current ?? "") + character;
    }
  }
  if (quoted) return null;
  if (current !== null) args.push(current);
  return args;
}

/**
 * The command an `Exec` value becomes for one file: %f, %F, %u and %U turn into the file's path
 * as one argument, %% into a percent sign, and every other field code is dropped. Answers null
 * when the entry has no command or takes no file.
 */
export function expandExec(exec: string, file: string): { command: string; args: string[] } | null {
  const parts = splitExec(exec);
  if (!parts) return null;
  let takesFile = false;
  const expanded: string[] = [];
  for (const part of parts) {
    const value = part.replace(/%(.?)/g, (_match, code: string) => {
      if (code === "%") return "%";
      if (code === "f" || code === "F" || code === "u" || code === "U") {
        takesFile = true;
        return file;
      }
      return "";
    });
    // An argument that was only a dropped field code, such as %i, leaves nothing behind.
    if (value !== "" || !part.includes("%")) expanded.push(value);
  }
  const [command, ...args] = expanded;
  return command && takesFile ? { command, args } : null;
}

/** `mimeinfo.cache`: which programs registered for each type. */
export function parseMimeCache(text: string): Map<string, string[]> {
  const cache = new Map<string, string[]>();
  for (const [type, ids] of iniGroups(text).get("MIME Cache") ?? []) {
    cache.set(type, ids.split(";").filter(Boolean));
  }
  return cache;
}

export interface MimeApps {
  defaults: Map<string, string[]>;
  added: Map<string, string[]>;
  removed: Map<string, string[]>;
}

/** `mimeapps.list`: the person's or the system's default, added and removed programs per type. */
export function parseMimeApps(text: string): MimeApps {
  const groups = iniGroups(text);
  const group = (name: string) =>
    new Map(
      [...(groups.get(name) ?? [])].map(([type, ids]) => [type, ids.split(";").filter(Boolean)]),
    );
  return {
    defaults: group("Default Applications"),
    added: group("Added Associations"),
    removed: group("Removed Associations"),
  };
}

/** What one folder says about programs, strongest folder first in a list. */
export interface AppSource {
  apps?: MimeApps;
  cache?: Map<string, string[]>;
}

/**
 * The programs for a file, best first: for each type from the file's own to its parents, the
 * defaults, then the added ones, then every registered one; a removal in a stronger folder hides
 * the program in weaker ones.
 */
export function candidateIds(types: readonly string[], sources: readonly AppSource[]): string[] {
  const ids = new Set<string>();
  for (const type of types) {
    const removed = new Set<string>();
    const defaults: string[] = [];
    const rest: string[] = [];
    for (const source of sources) {
      const keep = (list: string[] | undefined, into: string[]) => {
        for (const id of list ?? []) if (!removed.has(id)) into.push(id);
      };
      keep(source.apps?.defaults.get(type), defaults);
      keep(source.apps?.added.get(type), rest);
      for (const id of source.apps?.removed.get(type) ?? []) removed.add(id);
      keep(source.cache?.get(type), rest);
    }
    for (const id of [...defaults, ...rest]) ids.add(id);
  }
  return [...ids];
}

/** `globs2` of the shared MIME database: the type of each plain `*.extension` pattern. */
export function parseGlobs(text: string): Map<string, string> {
  const types = new Map<string, string>();
  for (const line of text.split("\n")) {
    const [, type, glob] = line.startsWith("#") ? [] : line.trim().split(":");
    const extension = glob?.startsWith("*.") ? glob.slice(2).toLowerCase() : "";
    if (type && extension && !/[*?[]/.test(extension) && !types.has(extension)) {
      types.set(extension, type);
    }
  }
  return types;
}

/** A file's type by its name, the longest known extension first ("a.tar.gz" before "gz"). */
export function typeByName(name: string, globs: ReadonlyMap<string, string>): string | null {
  const lower = name.toLowerCase();
  for (let dot = lower.indexOf("."); dot >= 0; dot = lower.indexOf(".", dot + 1)) {
    const type = globs.get(lower.slice(dot + 1));
    if (type) return type;
  }
  return null;
}

/** `subclasses` of the shared MIME database: each type's parents ("text/markdown text/plain"). */
export function parseSubclasses(text: string): Map<string, string[]> {
  const parents = new Map<string, string[]>();
  for (const line of text.split("\n")) {
    const [child, parent] = line.trim().split(/\s+/);
    if (child && parent) parents.set(child, [...(parents.get(child) ?? []), parent]);
  }
  return parents;
}

/** A type followed by its parents, nearest first: a Markdown file also opens in a text editor. */
export function withParents(type: string, parents: ReadonlyMap<string, string[]>): string[] {
  const types = [type];
  for (let index = 0; index < types.length && types.length < 16; index += 1) {
    for (const parent of parents.get(types[index] ?? "") ?? []) {
      if (!types.includes(parent)) types.push(parent);
    }
  }
  return types;
}

/** Where a Linux desktop keeps programs and types, strongest first (XDG base directory spec). */
export function dataFolders(env: Record<string, string | undefined>, home: string): string[] {
  const own = env.XDG_DATA_HOME || join(home, ".local", "share");
  const shared = (env.XDG_DATA_DIRS || "/usr/local/share:/usr/share").split(":");
  const exported = [
    join(own, "flatpak", "exports", "share"),
    "/var/lib/flatpak/exports/share",
    "/var/lib/snapd/desktop",
  ];
  return [...new Set([own, ...shared, ...exported].filter((folder) => folder.startsWith("/")))];
}

/** Where `mimeapps.list` may also sit: the configuration folders, the person's own first. */
export function configFolders(env: Record<string, string | undefined>, home: string): string[] {
  const own = env.XDG_CONFIG_HOME || join(home, ".config");
  const shared = (env.XDG_CONFIG_DIRS || "/etc/xdg").split(":");
  return [...new Set([own, ...shared].filter((folder) => folder.startsWith("/")))];
}

const MIME_TYPE = /^[\w.+-]+\/[\w.+-]+$/;
const text = (path: string) => readFile(path, "utf8").catch(() => null);

function run(command: string, args: string[], timeout: number): Promise<string | null> {
  return new Promise((resolve) => {
    execFile(command, args, { timeout, windowsHide: true }, (error, stdout) =>
      resolve(error ? null : stdout),
    );
  });
}

async function linuxTypes(file: string, folders: readonly string[]): Promise<string[]> {
  const asked = (await run("xdg-mime", ["query", "filetype", file], 3_000))?.trim() ?? "";
  let type = MIME_TYPE.test(asked) ? asked : null;
  const parents = new Map<string, string[]>();
  for (const folder of folders) {
    if (type === null) {
      const globs = await text(join(folder, "mime", "globs2"));
      if (globs !== null) type = typeByName(basename(file), parseGlobs(globs));
    }
    const subclasses = await text(join(folder, "mime", "subclasses"));
    for (const [child, list] of subclasses === null ? [] : parseSubclasses(subclasses)) {
      parents.set(child, [...(parents.get(child) ?? []), ...list]);
    }
  }
  return type === null ? [] : withParents(type, parents);
}

async function readEntry(
  id: string,
  folders: readonly string[],
  language: string,
): Promise<DesktopEntry | null> {
  if (!/^[^/\0]+\.desktop$/.test(id)) return null;
  // "vendor-app.desktop" may name applications/vendor/app.desktop.
  const names = id.includes("-") ? [id, id.replace("-", "/")] : [id];
  for (const folder of folders) {
    for (const name of names) {
      const content = await text(join(folder, "applications", name));
      // The strongest folder's file decides, a hidden one included.
      if (content !== null) return parseDesktopEntry(content, language);
    }
  }
  return null;
}

const MENU_ENTRIES = 24;

/** The programs this Linux desktop registered for the file, with a command that takes it. */
async function linuxCandidates(
  file: string,
  language: string,
  env: Record<string, string | undefined>,
): Promise<{ name: string; command: string; args: string[] }[]> {
  const home = homedir();
  const folders = dataFolders(env, home);
  const types = await linuxTypes(file, folders);
  if (types.length === 0) return [];
  const sources: AppSource[] = [];
  for (const folder of configFolders(env, home)) {
    const apps = await text(join(folder, "mimeapps.list"));
    if (apps !== null) sources.push({ apps: parseMimeApps(apps) });
  }
  for (const folder of folders) {
    const apps = await text(join(folder, "applications", "mimeapps.list"));
    const cache = await text(join(folder, "applications", "mimeinfo.cache"));
    sources.push({
      ...(apps === null ? {} : { apps: parseMimeApps(apps) }),
      ...(cache === null ? {} : { cache: parseMimeCache(cache) }),
    });
  }
  const found: { name: string; command: string; args: string[] }[] = [];
  const seen = new Set<string>();
  for (const id of candidateIds(types, sources)) {
    if (found.length >= MENU_ENTRIES) break;
    const entry = await readEntry(id, folders, language);
    const launch = entry ? expandExec(entry.exec, file) : null;
    if (!entry || !launch || seen.has(entry.exec) || seen.has(entry.name)) continue;
    seen.add(entry.exec).add(entry.name);
    found.push({ name: entry.name, ...launch });
  }
  return found;
}

/** What the shell lends this module: Electron's own pieces and the page's server and language. */
export interface OpenFileHost {
  platform: NodeJS.Platform;
  env: Record<string, string | undefined>;
  /** The configured Novogent origin. */
  server: string;
  /** The verified local working directory, absent for remote sessions. */
  workspace?: string;
  /** The app's temp area, where copies live. */
  temp: string;
  language: string;
  t: Translate;
  /** Fetches with the main window's session, so the person's session cookie goes along. */
  fetch: Fetcher;
  window: BrowserWindow;
  shell: Pick<Shell, "openPath" | "showItemInFolder">;
  dialog: Pick<Dialog, "showOpenDialog">;
  menu: Pick<typeof Menu, "buildFromTemplate">;
}

const problem = (name: OpenFileProblem): OpenFileResult => ({ ok: false, problem: name });

/** Starts a program with the file as an argument, on its own: no shell, nothing read back. */
function launch(command: string, args: string[], verbatim = false): Promise<boolean> {
  return new Promise((resolve) => {
    const child = spawn(command, args, {
      detached: true,
      stdio: "ignore",
      shell: false,
      windowsVerbatimArguments: verbatim,
    });
    child.once("error", () => resolve(false));
    child.once("spawn", () => {
      child.unref();
      resolve(true);
    });
  });
}

async function pickFile(
  host: OpenFileHost,
  options: { title: string; defaultPath: string; apps?: boolean },
): Promise<string | null> {
  const picked = await host.dialog.showOpenDialog(host.window, {
    title: options.title,
    defaultPath: options.defaultPath,
    properties: ["openFile"],
    ...(options.apps
      ? { filters: [{ name: host.t("files.applications"), extensions: ["app"] }] }
      : {}),
  });
  return picked.canceled ? null : (picked.filePaths[0] ?? null);
}

/** A native menu at the pointer; answers the chosen item's index, or null when it closes. */
function pickFromMenu(
  host: OpenFileHost,
  labels: readonly (string | null)[],
): Promise<number | null> {
  return new Promise((resolve) => {
    let settled = false;
    const settle = (index: number | null) => {
      if (settled) return;
      settled = true;
      resolve(index);
    };
    const menu = host.menu.buildFromTemplate(
      labels.map((label, index) =>
        label === null ? { type: "separator" as const } : { label, click: () => settle(index) },
      ),
    );
    // The menu can report that it closed before the chosen item's click arrives.
    menu.popup({ window: host.window, callback: () => setTimeout(() => settle(null), 200) });
  });
}

async function chooseOnLinux(host: OpenFileHost, file: string): Promise<OpenFileResult | null> {
  const candidates = await linuxCandidates(file, host.language, host.env);
  if (candidates.length > 0) {
    const labels = [...candidates.map((candidate) => candidate.name), null, host.t("files.other")];
    const index = await pickFromMenu(host, labels);
    if (index === null) return problem("cancelled");
    const chosen = candidates[index];
    if (chosen) return (await launch(chosen.command, chosen.args)) ? null : problem("failed");
  }
  const program = await pickFile(host, {
    title: host.t("files.chooseProgram"),
    defaultPath: "/usr/bin",
  });
  if (program === null) return problem("cancelled");
  const runnable = await access(program, constants.X_OK).then(
    () => true,
    () => false,
  );
  if (!runnable || !(await isRegularFile(program))) return problem("no-app");
  return (await launch(program, [file])) ? null : problem("failed");
}

async function chooseOnMac(host: OpenFileHost, file: string): Promise<OpenFileResult | null> {
  const picked = await pickFile(host, {
    title: host.t("files.chooseApp"),
    defaultPath: "/Applications",
    apps: true,
  });
  if (picked === null) return problem("cancelled");
  if (!picked.toLowerCase().endsWith(".app")) return problem("no-app");
  const opened = await run("/usr/bin/open", ["-a", picked, file], 30_000);
  return opened === null ? problem("failed") : null;
}

/** The system's own "Open with" window; it takes the rest of the command line as the file, unquoted. */
async function chooseOnWindows(host: OpenFileHost, file: string): Promise<OpenFileResult | null> {
  const system = host.env.SystemRoot ?? host.env.windir ?? "C:\\Windows";
  const started = await launch(
    win32.join(system, "System32", "rundll32.exe"),
    ["shell32.dll,OpenAs_RunDLL", file],
    true,
  );
  return started ? null : problem("failed");
}

/** Null when the program started; a cancelled menu or dialog and a failed start name themselves. */
function choose(host: OpenFileHost, file: string): Promise<OpenFileResult | null> {
  if (host.platform === "win32") return chooseOnWindows(host, file);
  if (host.platform === "darwin") return chooseOnMac(host, file);
  return chooseOnLinux(host, file);
}

async function factsOf(path: string): Promise<FileFacts | null> {
  const facts = await stat(path).catch(() => null);
  return facts && { file: facts.isFile(), size: facts.size, mtimeMs: facts.mtimeMs };
}

/**
 * Handles one `openFile` call from the app page. `raw` is whatever the page sent; a request that
 * does not parse, or any error on the way, answers "failed".
 */
export async function openFile(raw: unknown, host: OpenFileHost): Promise<OpenFileResult> {
  const parsed = openFileRequestSchema.safeParse(raw);
  if (!parsed.success) return problem("failed");
  const request = parsed.data;
  const listedName = request.path.slice(request.path.lastIndexOf("/") + 1);
  try {
    let file: string | null = null;
    const candidate = localCandidate(request.serverPath, host.platform);
    // The server's path must name the listed file: the page cannot point the shell at another one.
    if (
      candidate !== null &&
      host.workspace &&
      candidate === join(host.workspace, request.path) &&
      basename(candidate) === listedName &&
      insideFolder(host.workspace, candidate)
    ) {
      if (isSameFile(await factsOf(candidate), request)) file = candidate;
    }
    const where = file === null ? "copy" : "in-place";
    // The system opens a link by what it leads to, and a copy by its cleaned name.
    const name = file === null ? localName(request.path) : basename(await realpath(file));
    if (request.how === "open" && !(opensAsDocument(listedName) && opensAsDocument(name)))
      return problem("unsafe");
    file ??= await fetchCopy(
      copiesRoot(host.temp),
      request,
      host.server,
      host.fetch,
      downloadMarker(host.platform),
    );
    if (file === null) return problem("download");

    if (request.how === "reveal") {
      host.shell.showItemInFolder(file);
      return { ok: true, where };
    }
    if (request.how === "open") {
      const error = await host.shell.openPath(file);
      return error === "" ? { ok: true, where } : problem("no-app");
    }
    return (await choose(host, file)) ?? { ok: true, where };
  } catch {
    return problem("failed");
  }
}
