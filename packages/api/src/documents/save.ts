import { documents, folder, type HermesApi } from "@novogent/hermes";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, join, posix } from "node:path";

import { documentText, type LeftOut } from "./document-text";

/** The kinds of picture Hermes puts into a Word file. */
const PICTURES = new Set([".png", ".jpg", ".jpeg", ".gif", ".bmp"]);
const PICTURE_BYTES = 10 * 1024 * 1024;
const PICTURES_BYTES = 40 * 1024 * 1024;

export interface ToSave {
  name: string;
  text: string;
  /** The working-folder file the text is from. */
  path?: string | undefined;
}

/**
 * Writes Markdown as a Word file and returns its bytes. Hermes writes beside a file it is named, so
 * the text gets a hidden folder of its own for that moment, with copies of the pictures it shows.
 * Those are read under the working folder's rules, so the caller must have checked that the person
 * may browse it.
 */
export async function exportWord(
  api: HermesApi,
  { name, text, path }: ToSave,
): Promise<{ bytes: Buffer<ArrayBuffer>; leftOut: LeftOut }> {
  const root = api.filesRoot;
  // Hermes's file routes reach only the working folder where there is one.
  const work = await mkdtemp(join(root ?? tmpdir(), ".novogent-save-"));
  try {
    let total = 0;
    let count = 0;
    const copies = new Map<string, string | null>();
    const place = async (target: string): Promise<string | null> => {
      const kind = extname(target).toLowerCase();
      if (path === undefined || !PICTURES.has(kind)) return null;
      const held = copies.get(target);
      if (held !== undefined) return held;
      const from = posix.normalize(posix.join(posix.dirname(path), target));
      const bytes = await folder.readSmall(api, from, PICTURE_BYTES).catch(() => null);
      let copy: string | null = null;
      if (bytes && total + bytes.length <= PICTURES_BYTES) {
        total += bytes.length;
        count += 1;
        copy = `picture-${count}${kind}`;
        await writeFile(join(work, copy), bytes);
      }
      copies.set(target, copy);
      return copy;
    };
    const { text: ready, leftOut } = await documentText(text, name, place);
    const file = await documents.writeWord(api, work, ready);
    return { bytes: await readFile(file), leftOut };
  } finally {
    await rm(work, { recursive: true, force: true }).catch(() => undefined);
  }
}

/** A name every system takes as a file's, from a report's title. */
export function fileNameOf(name: string): string {
  const clean = name
    // oxlint-disable-next-line no-control-regex -- a title may hold any character
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+|\.+$/g, "")
    .slice(0, 120)
    .trim();
  return clean || "document";
}
