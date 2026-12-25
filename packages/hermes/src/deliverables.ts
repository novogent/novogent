import { randomUUID } from "node:crypto";
import { open, realpath, rename, rm, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, extname, isAbsolute, join, relative, sep } from "node:path";

import { fileRoots, servedPath, type FileOwner } from "./file-roots";
import type { HermesInstall } from "./install";
import { withPictures } from "./page-pictures";

// A Bot hands a file over by naming it in its reply: a `MEDIA:<path>` line, or a bare absolute or
// `~/` path with a deliverable extension (Hermes's deliverable mode, user-guide/features/
// deliverable-mode.md). Hermes's messaging gateways turn those into attachments; its socket clients
// read the reply text, so Novogent finds them the same way. The extension list and the patterns
// follow `MEDIA_DELIVERY_EXTS`, `MEDIA_TAG_CLEANUP_RE` and `extract_local_files` in
// gateway/platforms/base.py at 0.23.4. Every person in the company sees a Bot's chat, so only
// Hermes's strict roots are served: its caches and the company's working folder.

const words = (groups: string[]) =>
  groups.flatMap((group) => group.split(" ").map((ext) => `.${ext}`));
const IMAGES = words(["png jpg jpeg gif webp"]);
const EXTENSIONS = words([
  "png jpg jpeg gif webp bmp tiff svg",
  "mp4 mov avi mkv webm 3gp",
  "mp3 m2a wav ogg opus m4a flac",
  "pdf docx doc odt rtf txt md epub",
  "xlsx xls ods csv tsv json xml yaml yml",
  "kmz kml geojson gpx",
  "pptx ppt odp key",
  "zip tar gz tgz bz2 xz 7z rar apk ipa",
  "html htm",
]);
// Longest first, so `.tar` never stops a match that `.tar.gz` extends.
const ALTERNATION = EXTENSIONS.map((ext) => ext.slice(1))
  .sort((a, b) => b.length - a.length)
  .join("|");
const MEDIA_TAG = new RegExp(
  `[\`"'*_]{0,3}MEDIA:\\s*(?<path>\`[^\`\\n]+?\`|"[^"\\n]+?"|'[^'\\n]+?'|(?:~/|/)\\S+?(?:[^\\S\\n]+\\S+?)*?\\.(?:${ALTERNATION}))` +
    `(?=[\\s\`"'*_,;:)\\]}\\[]|MEDIA:|\\.(?:\\s|$)|$)[\`"'*_]{0,3}\\.?`,
  "gi",
);
const BARE_PATH = new RegExp(
  `(?<![/:\\w.])(?:~/|/)(?:[\\w.\\-]+/)*[\\w.\\-]+\\.(?:${ALTERNATION})\\b`,
  "gi",
);

/** Inline code that is a path and nothing else: the way most models name a file they made. */
const CODE_PATH = new RegExp(`\`(?<path>(?:~/|/)[^\`\\n]*\\.(?:${ALTERNATION}))\``, "gi");

/** The largest file a person can download from a chat. */
export const MAX_DELIVERABLE_BYTES = 50 * 1024 * 1024;

const AUDIO_TYPES: Record<string, string> = {
  ".mp3": "audio/mpeg",
  ".m2a": "audio/mpeg",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".opus": "audio/ogg",
  ".m4a": "audio/mp4",
  ".flac": "audio/flac",
  ".webm": "audio/webm",
};

/** The type a recording plays as, by its name; null for a file that is not a recording. */
export function audioType(path: string): string | null {
  return AUDIO_TYPES[extname(path).toLowerCase()] ?? null;
}

/** A file a Bot's reply hands over. */
export interface Deliverable {
  /** The real path on the Hermes machine; the server reads it again for each download. */
  path: string;
  name: string;
  /** A picture shows in the chat; anything else is a file card. */
  kind: "image" | "file";
  size: number;
  /** Its path inside the company's working folder, when it is there: the Files page opens it. */
  folderPath?: string;
}

export class DeliverableRefused extends Error {}

/**
 * Spans of fenced code, inline code and quoted lines, where a path is an example, not a file, and
 * preview lines, whose file the reply draws in place rather than hands over.
 */
function protectedSpans(text: string, inlineCode = true): [number, number][] {
  const spans: [number, number][] = [];
  for (const match of text.matchAll(/^::preview\{[^}\n]*\}/gm))
    spans.push([match.index, match.index + match[0].length]);
  for (const match of text.matchAll(/^(```|~~~)[^\n]*\n[\s\S]*?(?:^\1[^\n]*$|(?![\s\S]))/gm))
    spans.push([match.index, match.index + match[0].length]);
  if (inlineCode)
    for (const match of text.matchAll(/`[^`\n]+`/g))
      spans.push([match.index, match.index + match[0].length]);
  for (const match of text.matchAll(/^>[^\n]*$/gm))
    spans.push([match.index, match.index + match[0].length]);
  return spans;
}

const inside = (spans: [number, number][], at: number) =>
  spans.some(([start, end]) => at >= start && at < end);

const unquote = (path: string) => path.replace(/^[`"']|[`"']$/g, "").trim();
const expand = (path: string) => (path.startsWith("~/") ? join(homedir(), path.slice(2)) : path);

const servable = (path: string, roots: string[]) => servedPath(expand(path), roots);

/**
 * Splits a reply into the words a person reads and the files it hands over. A named file counts
 * only when it exists inside the served folders; any other path stays in the words as written. One
 * written as inline code keeps its name there, because a sentence is usually built around it.
 * `unserved` lists the `MEDIA:` paths that handed nothing over, which the Bot is told about.
 */
export async function findDeliverables(
  install: HermesInstall,
  bot: FileOwner,
  text: string,
): Promise<{ text: string; files: Deliverable[]; unserved: string[] }> {
  if (!text.includes("/")) return { text, files: [], unserved: [] };
  const spans = protectedSpans(text);
  const found: { raw: string; path: string; tagged?: true; name?: string }[] = [];
  for (const match of text.matchAll(MEDIA_TAG)) {
    if (inside(spans, match.index)) continue;
    found.push({ raw: match[0], path: unquote(match.groups?.path ?? ""), tagged: true });
  }
  const tagged = found.map((each) => each.raw).join("\n");
  for (const match of text.matchAll(BARE_PATH)) {
    if (inside(spans, match.index) || tagged.includes(match[0])) continue;
    found.push({ raw: match[0], path: match[0] });
  }
  const examples = protectedSpans(text, false);
  for (const match of text.matchAll(CODE_PATH)) {
    if (inside(examples, match.index) || tagged.includes(match[0])) continue;
    const path = match.groups?.path ?? "";
    found.push({ raw: match[0], path, name: `\`${basename(path)}\`` });
  }
  if (found.length === 0) return { text, files: [], unserved: [] };

  const roots = await fileRoots(install, bot, "reply");
  const folder = await realFolder(bot.workspace);
  const files: Deliverable[] = [];
  const unserved: string[] = [];
  let words = text;
  for (const { raw, path, tagged, name } of found) {
    const real = await servable(path, roots);
    if (!real || !EXTENSIONS.includes(extname(real).toLowerCase())) {
      if (tagged) unserved.push(path);
      continue;
    }
    words = words.replace(raw, () => name ?? "");
    if (files.some((file) => file.path === real)) continue;
    const size = await sizeOf(real);
    if (size === null) {
      if (tagged) unserved.push(path);
      continue;
    }
    files.push(deliverable(real, size, folder));
  }
  return { text: words.replace(/\n{3,}/g, "\n\n").trim(), files, unserved };
}

/** A regular file's size, or null when it is not one. */
async function sizeOf(real: string): Promise<number | null> {
  return open(real, "r").then(
    async (file) => {
      try {
        const info = await file.stat();
        return info.isFile() ? info.size : null;
      } finally {
        await file.close();
      }
    },
    () => null,
  );
}

/** The working folder's real path, to tell which handed-over files lie inside it. */
async function realFolder(workspace: string | undefined): Promise<string | null> {
  return workspace ? realpath(workspace).catch(() => null) : null;
}

function deliverable(real: string, size: number, folder: string | null): Deliverable {
  const name = basename(real);
  return {
    path: real,
    name,
    kind: IMAGES.includes(extname(name).toLowerCase()) ? "image" : "file",
    size,
    ...(folder && real.startsWith(folder + sep) ? { folderPath: relative(folder, real) } : {}),
  };
}

/** The largest page a preview draws in a chat; a larger one is handed over as a file. */
export const MAX_PREVIEW_BYTES = 5 * 1024 * 1024;
const PAGES = [".html", ".htm"];

/** The served file a preview line names, or why the chat shows nothing for it. */
async function previewFile(
  install: HermesInstall,
  bot: FileOwner,
  path: string,
): Promise<{ real: string; size: number; roots: string[] } | string> {
  const named = expand(path.trim());
  const absolute = isAbsolute(named) ? named : bot.workspace ? join(bot.workspace, named) : null;
  if (!absolute || !EXTENSIONS.includes(extname(absolute).toLowerCase()))
    return "not a deliverable name";
  const roots = await fileRoots(install, bot, "reply");
  const real = await servable(absolute, roots);
  const size = real && EXTENSIONS.includes(extname(real).toLowerCase()) ? await sizeOf(real) : null;
  return real && size !== null
    ? { real, size, roots }
    : "outside the folders a Bot hands files from";
}

/** Whether the chat shows the file a `::preview` line names, under the rules of `readPreview`. */
export async function previewShows(
  install: HermesInstall,
  bot: FileOwner,
  path: string,
): Promise<boolean> {
  return typeof (await previewFile(install, bot, path)) !== "string";
}

/** What a `::preview{file="…"}` line shows: a page to draw, or any other file to hand over. */
export type Preview =
  | { kind: "page"; name: string; text: string }
  | { kind: "file"; file: Deliverable };

/**
 * The file a preview line names, under the rules of `readDeliverable`. A relative name is read
 * from the Bot's working folder, where the Bot works. A page comes with its own pictures in it
 * (`withPictures`).
 */
export async function readPreview(
  install: HermesInstall,
  bot: FileOwner,
  path: string,
): Promise<Preview> {
  const served = await previewFile(install, bot, path);
  if (typeof served === "string") throw new DeliverableRefused(served);
  const { real, size, roots } = served;
  if (!PAGES.includes(extname(real).toLowerCase()) || size > MAX_PREVIEW_BYTES)
    return { kind: "file", file: deliverable(real, size, await realFolder(bot.workspace)) };
  const file = await open(real, "r");
  const text = await file.readFile("utf8").finally(() => file.close());
  return {
    kind: "page",
    name: basename(real),
    text: await withPictures(text, dirname(real), (named) => servable(named, roots)),
  };
}

/**
 * Reads a file a Bot handed over, under the same rules that listed it: a deliverable extension, a
 * real file inside the served folders, no env file, at most `MAX_DELIVERABLE_BYTES`.
 */
export async function readDeliverable(
  install: HermesInstall,
  bot: FileOwner,
  path: string,
): Promise<{ bytes: Uint8Array<ArrayBuffer>; name: string }> {
  if (!EXTENSIONS.includes(extname(path).toLowerCase()))
    throw new DeliverableRefused("not a deliverable name");
  const file = await readServed(path, await fileRoots(install, bot, "reply"));
  if (!EXTENSIONS.includes(extname(file.name).toLowerCase()))
    throw new DeliverableRefused("not a deliverable name");
  return file;
}

/**
 * Writes `bytes` in the place of a file a Bot handed over, under the rules it is read with. The file
 * must be there still: whoever reads it meanwhile gets all of the old content or all of the new.
 */
export async function replaceDeliverable(
  install: HermesInstall,
  bot: FileOwner,
  path: string,
  bytes: Uint8Array,
): Promise<void> {
  const real = await servable(path, await fileRoots(install, bot, "reply"));
  const info = real ? await stat(real).catch(() => null) : null;
  if (!real || !info?.isFile() || !EXTENSIONS.includes(extname(real).toLowerCase()))
    throw new DeliverableRefused("outside the folders a chat's files are read from");
  const next = join(dirname(real), `.${randomUUID()}.tmp`);
  try {
    await writeFile(next, bytes, { flag: "wx", mode: info.mode & 0o777 });
    await rename(next, real);
  } finally {
    await rm(next, { force: true });
  }
}

/**
 * Reads a recording to play in a chat: one a Bot handed over, or a person's voice note, which
 * Hermes stages in the profile's `attachments/` (`file.attach`). Only recordings, under the rules
 * of `readDeliverable` otherwise.
 */
export async function readRecording(
  install: HermesInstall,
  bot: FileOwner,
  path: string,
): Promise<{ bytes: Uint8Array<ArrayBuffer>; name: string; type: string }> {
  const type = audioType(path);
  if (!type) throw new DeliverableRefused("not a recording");
  const file = await readServed(path, await fileRoots(install, bot, "recording"));
  if (audioType(file.name) !== type)
    throw new DeliverableRefused("not the declared recording type");
  return { ...file, type };
}

/**
 * Reads a file a person sent with a message that Hermes staged from its bytes (a file the working
 * folder does not keep): from a profile's `attachments/`, or the working folder's
 * `.hermes/attachments/` for a profile whose `attachments.storage` is `workspace`. A reference
 * relative to the working folder names a file kept there when it was sent.
 * Any name but an env file, at most `MAX_DELIVERABLE_BYTES`. The caller vouches that the
 * conversation it reads for was given this very file.
 */
export async function readAttachment(
  install: HermesInstall,
  bot: FileOwner,
  path: string,
): Promise<{ bytes: Uint8Array<ArrayBuffer>; name: string }> {
  const named = expand(path.trim());
  if (isAbsolute(named)) return readServed(named, await fileRoots(install, bot, "staged"));
  if (!bot.workspace) throw new DeliverableRefused("a relative path without a working folder");
  return readServed(join(bot.workspace, named), await fileRoots(install, bot, "reply"));
}

/**
 * When a file a chat reads last changed (ms) and its size, from the folders its door serves; null
 * when it is not there. It reads nothing of the file.
 */
export async function servedVersion(
  install: HermesInstall,
  bot: FileOwner,
  door: "image" | "deliverable" | "attachment",
  path: string,
): Promise<{ at: number; size: number } | null> {
  const named = expand(path.trim());
  const absolute = isAbsolute(named) ? named : bot.workspace ? join(bot.workspace, named) : null;
  if (!absolute) return null;
  const kind =
    door === "image" ? "image" : door === "attachment" && absolute === named ? "staged" : "reply";
  const real = await servable(absolute, await fileRoots(install, bot, kind));
  const info = real ? await stat(real).catch(() => null) : null;
  return info?.isFile() ? { at: Math.round(info.mtimeMs), size: info.size } : null;
}

async function readServed(
  path: string,
  roots: string[],
): Promise<{ bytes: Uint8Array<ArrayBuffer>; name: string }> {
  const real = await servable(path, roots);
  if (!real) throw new DeliverableRefused("outside the folders a chat's files are read from");
  const file = await open(real, "r");
  try {
    const info = await file.stat();
    if (!info.isFile() || info.size > MAX_DELIVERABLE_BYTES)
      throw new DeliverableRefused("not a file, or too large");
    const bytes = new Uint8Array(info.size);
    await file.read(bytes, 0, info.size, 0);
    return { bytes, name: basename(real) };
  } finally {
    await file.close();
  }
}
