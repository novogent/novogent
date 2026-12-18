import { createReadStream, createWriteStream, mkdirSync } from "node:fs";
import { isAbsolute, relative, sep } from "node:path";
import { pipeline } from "node:stream/promises";

import { create, extract } from "tar";

import { decryptWith, encryptTo } from "./keys";

/** The folder inside a backup the company's working folder goes under. */
export const WORKSPACE_ENTRY = "workspace";

export interface SealOptions {
  /** The folder the backup's own parts were gathered in. */
  staging: string;
  /** Those parts, as paths inside `staging`; the first is read first when a backup is opened. */
  entries: readonly string[];
  /** The company's working folder, which goes in as it is under `workspace/`. */
  workspace: string | null;
  recipient: string;
  output: string;
}

/**
 * Writes the parts and the working folder into one gzipped tar encrypted to the recovery key, read
 * from where they are, so the working folder is never copied twice on the disk.
 */
export async function sealArchive(options: SealOptions): Promise<void> {
  const { workspace } = options;
  // A hard link names the path its first copy went in under, which the renaming below changes.
  const renamed = new Map<string, string>();
  const pack = create(
    {
      cwd: options.staging,
      gzip: true,
      portable: true,
      // The working folder is named by its absolute path, whose root tar reports dropping.
      onwarn: () => undefined,
      onWriteEntry(entry) {
        if (entry.type === "Link" && entry.linkpath)
          entry.linkpath = renamed.get(entry.linkpath) ?? entry.linkpath;
        if (!workspace || !entry.absolute) return;
        const inside = relative(workspace, entry.absolute);
        if (inside.startsWith("..") || isAbsolute(inside)) return;
        const name = [WORKSPACE_ENTRY, ...inside.split(sep).filter(Boolean)].join("/");
        const path = entry.type === "Directory" ? `${name}/` : name;
        renamed.set(entry.path, path);
        entry.path = path;
      },
    },
    [...options.entries, ...(workspace ? [workspace] : [])],
  );
  const sealed = await encryptTo(options.recipient, pack);
  await pipeline(sealed, createWriteStream(options.output, { mode: 0o600 }));
}

/**
 * Opens a backup with the recovery key into `into`, a folder only this user can write to; a wrong
 * key throws before anything is written. A working folder of large, highly compressible files
 * passes tar's default ratio limit, which would leave that backup unopenable, so it is lifted.
 */
export async function openArchive(file: string, key: string, into: string): Promise<void> {
  const plain = await decryptWith(key, createReadStream(file));
  mkdirSync(into, { recursive: true, mode: 0o700 });
  await extract({ input: plain, cwd: into, strict: true, maxDecompressionRatio: Infinity });
}
