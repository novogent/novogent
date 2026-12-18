import { execFileSync } from "node:child_process";
import { crc32 } from "node:zlib";

import { repository } from "./paths.ts";

/** The working tree a capture was taken from. */
export interface EvidenceStamp {
  /** The `HEAD` commit, abbreviated. */
  readonly head: string;
  /** Paths `git status --porcelain` lists: other agents' uncommitted edits render too. */
  readonly dirtyPaths: number;
}

let cached: EvidenceStamp | undefined;

/**
 * The commit and dirty-path count of the checkout. Read once per process: the
 * stack serves every uncommitted edit, so evidence records how dirty the tree
 * was rather than claiming only the change under test was on screen.
 */
export function evidenceStamp(): EvidenceStamp {
  if (cached) return cached;
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: repository, encoding: "utf8" }).trim();
  let head: string;
  try {
    head = git("rev-parse", "--short", "HEAD");
  } catch {
    head = "no-commit";
  }
  const status = git("status", "--porcelain");
  cached = { head, dirtyPaths: status ? status.split("\n").length : 0 };
  return cached;
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/**
 * Adds a PNG `tEXt` chunk after the header chunk, so the image itself carries
 * its stamp (`exiftool` or any PNG reader shows it) without a painted overlay
 * changing what the page looked like.
 */
export function stampPng(png: Buffer, keyword: string, text: string): Buffer {
  if (!png.subarray(0, 8).equals(PNG_SIGNATURE)) throw new Error("not a PNG");
  const headerEnd = 8 + 4 + 4 + png.readUInt32BE(8) + 4;
  const type = Buffer.from("tEXt", "latin1");
  const data = Buffer.concat([
    Buffer.from(keyword, "latin1"),
    Buffer.from([0]),
    Buffer.from(text, "latin1"),
  ]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([type, data])));
  return Buffer.concat([
    png.subarray(0, headerEnd),
    length,
    type,
    data,
    crc,
    png.subarray(headerEnd),
  ]);
}

/** The `tEXt` chunks of a PNG, by keyword. */
export function readPngText(png: Buffer): Record<string, string> {
  const texts: Record<string, string> = {};
  let offset = 8;
  while (offset + 8 <= png.length) {
    const length = png.readUInt32BE(offset);
    const type = png.toString("latin1", offset + 4, offset + 8);
    if (type === "tEXt") {
      const data = png.subarray(offset + 8, offset + 8 + length);
      const split = data.indexOf(0);
      texts[data.toString("latin1", 0, split)] = data.toString("latin1", split + 1);
    }
    offset += 12 + length;
  }
  return texts;
}
