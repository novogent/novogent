import { z } from "zod";

// The address a chat's file is read again by (ADR-029). The server signs what a conversation named,
// so a reader brings back the address and never a path of its own choosing. Its words are plain:
// they say nothing the conversation did not already show whoever holds it.

const REF = /^nf1\.([\w-]{32})\.([0-9a-z]{1,12})\.([\w-]+)\/([^/]*)$/;

/** Longer than any path Hermes serves once it is signed. */
export const FILE_REF_MAX = 16_384;
export const fileRefSchema = z.string().min(1).max(FILE_REF_MAX);

/** Who may open the file: a chat (`chat:` and its topic), a group, or whoever gives the Bot work. */
export const placeSchema = z.union([
  z.templateLiteral(["chat:", z.string()]),
  z.templateLiteral(["group:", z.string()]),
  z.literal("work"),
]);
export type FilePlace = z.infer<typeof placeSchema>;

const wordsSchema = z.tuple([z.string(), z.string(), placeSchema, z.string()]);

/** The parts of a file's address, unchecked: only the server can tell whether it signed them. */
export interface FileRef {
  mac: string;
  /** What the signature covers. */
  signed: string;
  /** When the conversation last had this file in hand (ms). */
  at: number;
  botId: string;
  /** The Bot's place on a computer, which changes when the Bot moves. */
  binding: string;
  place: FilePlace;
  path: string;
  name: string;
}

const encode = (text: string) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(text)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
const decode = (text: string) =>
  new TextDecoder("utf-8", { fatal: true }).decode(
    Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (char) =>
      char.charCodeAt(0),
    ),
  );

/** The words a signature covers, ending in the file's name so a client reads its kind from it. */
export const fileRefWords = (ref: Omit<FileRef, "mac" | "signed">): string =>
  `${Math.max(0, Math.round(ref.at)).toString(36)}.${encode(
    JSON.stringify([ref.botId, ref.binding, ref.place, ref.path]),
  )}/${ref.name.replaceAll("/", "_").replaceAll("\n", " ")}`;

export function readFileRef(text: string): FileRef | null {
  const [, mac, at, words, name] = REF.exec(text) ?? [];
  if (!mac || !at || !words || name === undefined) return null;
  try {
    const [botId, binding, place, path] = wordsSchema.parse(JSON.parse(decode(words)));
    return {
      mac,
      signed: `${at}.${words}/${name}`,
      at: Number.parseInt(at, 36),
      botId,
      binding,
      place,
      path,
      name,
    };
  } catch {
    return null;
  }
}

/** The same for one file of one conversation, whenever its address was given: a client's cache key. */
export const fileRefKey = (text: string): string =>
  text.replace(/^nf1\.[\w-]{32}\.[0-9a-z]+\./, "");

/** The page a `::preview{file="…"}` line names, as written, and where a reader opens it. */
export const previewRefSchema = z.object({ file: z.string(), path: z.string() });
export type PreviewRef = z.infer<typeof previewRefSchema>;
