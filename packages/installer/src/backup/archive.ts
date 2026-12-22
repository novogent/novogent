import {
  createReadStream,
  createWriteStream,
  lstatSync,
  mkdirSync,
  readFileSync,
  rmSync,
  statfsSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { readdir, readlink } from "node:fs/promises";
import { basename, isAbsolute, join, relative, sep } from "node:path";
import { pipeline } from "node:stream/promises";

import { create, extract } from "tar";
import { z } from "zod";

import { BackupError } from "./errors";
import { decryptWith, encryptTo } from "./keys";

/** The folder inside a backup the company's working folder goes under. */
export const WORKSPACE_ENTRY = "workspace";

/** The working folder's symbolic links, which strict extraction refuses when one leads outside. */
const LINKS_ENTRY = "workspace-links.json";
const linksSchema = z.array(z.strictObject({ path: z.string().min(1), target: z.string().min(1) }));

export interface SealOptions {
  /** The folder the backup's own parts were gathered in. */
  staging: string;
  /** Those parts, as paths inside `staging`; the first is read first when a backup is opened. */
  entries: readonly string[];
  /** The company's working folder, which goes in as it is under `workspace/`. */
  workspace: string | null;
  recipient: string;
  /** On the same disk as `staging`. */
  output: string;
  /** The free bytes of that disk (a test names its own). */
  free?: () => number;
}

/** What a backup leaves free on the disk, so the database and the Bots still write. */
export const KEEP_FREE_BYTES = 1024 ** 3;
/** How much is written between two looks at the disk. */
const LOOK_BYTES = 8 * 1024 ** 2;
/** The time between two looks while another program writes; the reserve covers what it adds. */
const LOOK_MS = 1000;

export function freeBytes(folder: string): number {
  const disk = statfsSync(folder);
  return disk.bavail * disk.bsize;
}

/** Refuses the backup when the disk would be left with `free` bytes and that is under the reserve. */
export function requireRoom(free: number): void {
  if (free < KEEP_FREE_BYTES)
    throw new BackupError("archive", "The disk has no room for this backup");
}

/**
 * Runs `dump`, another program writing `file`, and looks at the disk meanwhile: under the reserve
 * it aborts the signal, waits for `dump` to settle, removes `file` and refuses the backup.
 */
export async function dumpLeavingRoom<T>(
  file: string,
  free: () => number,
  dump: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const stop = new AbortController();
  const look = setInterval(() => {
    try {
      requireRoom(free());
    } catch (error) {
      clearInterval(look);
      stop.abort(error);
    }
  }, LOOK_MS);
  const [result] = await Promise.allSettled([dump(stop.signal)]);
  clearInterval(look);
  if (stop.signal.aborted) {
    rmSync(file, { force: true });
    throw stop.signal.reason;
  }
  if (result.status === "rejected") throw result.reason;
  return result.value;
}

/** Passes `bytes` on while they fit; the size of a compressed archive is known only at its end. */
async function* leavingRoom(bytes: AsyncIterable<Uint8Array>, free: () => number) {
  let ahead = LOOK_BYTES;
  for await (const chunk of bytes) {
    ahead += chunk.byteLength;
    if (ahead >= LOOK_BYTES) {
      requireRoom(free() - chunk.byteLength);
      ahead = 0;
    }
    yield chunk;
  }
}

/** Where `path` is inside `folder` as its path parts, or null for one outside it. */
function partsInside(folder: string, path: string): string[] | null {
  const inside = relative(folder, path);
  if (inside === ".." || inside.startsWith(`..${sep}`) || isAbsolute(inside)) return null;
  return inside.split(sep).filter(Boolean);
}

/** Every symbolic link under `folder`, by its path with `/`, and what it names, left unread. */
async function linksUnder(folder: string, parts: readonly string[] = []) {
  const links: z.infer<typeof linksSchema> = [];
  for (const entry of await readdir(join(folder, ...parts), { withFileTypes: true })) {
    const path = [...parts, entry.name];
    if (entry.isSymbolicLink())
      links.push({ path: path.join("/"), target: await readlink(join(folder, ...path)) });
    else if (entry.isDirectory()) links.push(...(await linksUnder(folder, path)));
  }
  return links;
}

/**
 * Writes the parts and the working folder into one gzipped tar encrypted to the recovery key, read
 * from where they are, so the working folder is never copied twice on the disk. Its symbolic links
 * go in as a list of their own, written to `staging`. A disk it would fill ends it with the
 * unfinished `output` in place.
 */
export async function sealArchive(options: SealOptions): Promise<void> {
  const { workspace, free = () => freeBytes(options.staging) } = options;
  requireRoom(free());
  const parts = [...options.entries];
  if (workspace) {
    const links = JSON.stringify(await linksUnder(workspace));
    writeFileSync(join(options.staging, LINKS_ENTRY), links, { mode: 0o600 });
    parts.push(LINKS_ENTRY);
  }
  // A hard link names the path its first copy went in under, which the renaming below changes.
  const renamed = new Map<string, string>();
  const pack = create(
    {
      cwd: options.staging,
      gzip: true,
      portable: true,
      // The working folder is named by its absolute path, whose root tar reports dropping.
      onwarn: () => undefined,
      filter: (path, entry) =>
        !workspace ||
        !("isSymbolicLink" in entry && entry.isSymbolicLink()) ||
        !isAbsolute(path) ||
        partsInside(workspace, path) === null,
      onWriteEntry(entry) {
        if (entry.type === "Link" && entry.linkpath)
          entry.linkpath = renamed.get(entry.linkpath) ?? entry.linkpath;
        if (!workspace || !entry.absolute) return;
        const inside = partsInside(workspace, entry.absolute);
        if (!inside) return;
        const name = [WORKSPACE_ENTRY, ...inside].join("/");
        const path = entry.type === "Directory" ? `${name}/` : name;
        renamed.set(entry.path, path);
        entry.path = path;
      },
    },
    [...parts, ...(workspace ? [workspace] : [])],
  );
  const sealed = await encryptTo(options.recipient, pack);
  const output = createWriteStream(options.output, { mode: 0o600 });
  await pipeline(leavingRoom(sealed, free), output);
}

/** Makes one listed link again, only at a free path whose folders are real ones inside `into`. */
function placeLink(into: string, { path, target }: z.infer<typeof linksSchema>[number]): void {
  const parts = [WORKSPACE_ENTRY, ...path.split("/")];
  if (parts.some((part) => !part || part === "." || part === ".." || basename(part) !== part))
    throw new Error("A link in the backup leads out of its folder");
  let folder = into;
  for (const part of parts.slice(0, -1)) {
    folder = join(folder, part);
    if (!lstatSync(folder, { throwIfNoEntry: false })?.isDirectory())
      throw new Error("A link in the backup has no folder of its own");
  }
  symlinkSync(target, join(folder, parts.at(-1) ?? ""));
}

/**
 * Opens a backup with the recovery key into `into`, a folder only this user can write to; a wrong
 * key throws before anything is written. A working folder of large, highly compressible files
 * passes tar's default ratio limit, which would leave that backup unopenable, so what it may write
 * is held to `limit` bytes instead: by default nine tenths of the free space, since the server
 * still runs on the rest.
 */
export async function openArchive(
  file: string,
  key: string,
  into: string,
  limit?: number,
): Promise<void> {
  const plain = await decryptWith(key, createReadStream(file));
  mkdirSync(into, { recursive: true, mode: 0o700 });
  const space = statfsSync(into);
  let left = limit ?? space.bavail * space.bsize * 0.9;
  await extract({
    input: plain,
    cwd: into,
    strict: true,
    maxDecompressionRatio: Infinity,
    onEntry(entry) {
      // Every entry takes a block of its own, so many empty files count too.
      left -= entry.size + space.bsize;
      if (left < 0) throw new Error("The backup needs more free space than this computer has");
    },
  });
  const list = join(into, LINKS_ENTRY);
  if (!lstatSync(list, { throwIfNoEntry: false })?.isFile()) return;
  for (const link of linksSchema.parse(JSON.parse(readFileSync(list, "utf8"))))
    placeLink(into, link);
}
