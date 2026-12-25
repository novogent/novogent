import { Directory, File, Paths } from "expo-file-system";
import { useSyncExternalStore } from "react";
import { Platform } from "react-native";

// Files on their way through the phone live in the cache folder, in two directories. What the person
// opened goes when the app locks, starts or loses its session. What they send or hand to another app
// stays while the app is locked, because both take the app to the background.

const OPENED = new Directory(Paths.cache, "opened");
const OUTGOING = new Directory(Paths.cache, "outgoing");
/** Room for a long name in any alphabet under the file system's 255 bytes. */
const NAME_MAX = 80;

let made = 0;
/** Grows each time the opened files go, so a page that shows one reads it again. */
let round = 0;
const listeners = new Set<() => void>();

/** The name on this phone and in an upload: no path, and no quote, which would end it there. */
function cleanName(name: string): string {
  const clean = Array.from(name.replace(/[\\/:*?"<>|\p{Cc}]/gu, "_").trim() || "file");
  if (clean.length <= NAME_MAX) return clean.join("");
  const whole = clean.join("");
  const dot = whole.lastIndexOf(".");
  const end = dot > 0 && whole.length - dot <= 12 ? whole.slice(dot) : "";
  return `${clean.slice(0, NAME_MAX - end.length).join("")}${end}`;
}

/** A place of its own for a file, so it keeps its name beside another one of that name. */
function place(within: Directory, name: string): File {
  made += 1;
  const folder = new Directory(within, `${Date.now().toString(36)}-${made}`);
  folder.create({ intermediates: true, idempotent: true });
  return new File(folder, cleanName(name));
}

function empty(kept: Directory | File): void {
  try {
    if (kept.exists) kept.delete();
  } catch {
    // The system empties the cache too; what is left goes at the next start.
  }
}

/** Puts a file the person opens on the phone; `write` fills it. */
export async function openedFile(
  name: string,
  write: (file: File) => Promise<unknown>,
): Promise<File> {
  const began = round;
  const file = place(OPENED, name);
  try {
    await write(file);
  } catch (error) {
    removeTemporary(file.uri);
    throw error;
  }
  if (began === round) return file;
  removeTemporary(file.uri);
  throw new Error("the opened files went meanwhile");
}

/** The last file handed to another app, which goes when the next one does. */
let given: string | null = null;

/**
 * Puts a file on the phone to hand it to another app. It is no opened file: with the app lock on,
 * the other app would find it gone before it read it.
 */
export async function givenFile(
  name: string,
  write: (file: File) => Promise<unknown>,
): Promise<File> {
  if (given) removeTemporary(given);
  const file = place(OUTGOING, name);
  given = file.uri;
  try {
    await write(file);
  } catch (error) {
    removeTemporary(file.uri);
    throw error;
  }
  return file;
}

/** A place for a file the person sends. */
export const outgoingFile = (name: string): File => place(OUTGOING, name);

/** Removes one temporary file with the place made for it; any other address is left alone. */
export function removeTemporary(uri: string): void {
  if (!uri.startsWith(OPENED.uri) && !uri.startsWith(OUTGOING.uri)) return;
  empty(new File(uri).parentDirectory);
}

/** Empties the opened files, as the app locks. */
export function emptyOpenedFiles(): void {
  empty(OPENED);
  round += 1;
  for (const listener of listeners) listener();
}

/** Removes the server's answers that iOS keeps on its own, from a server that did not forbid it. */
function emptyAnswers(): void {
  if (Platform.OS !== "ios") return;
  try {
    for (const folder of Paths.cache.list()) {
      if (!(folder instanceof Directory) || !new File(folder, "Cache.db").exists) continue;
      empty(new Directory(folder, "fsCachedData"));
      for (const end of ["", "-wal", "-shm"]) empty(new File(folder, `Cache.db${end}`));
    }
  } catch {
    // A folder that cannot be listed is tried again at the next start.
  }
}

/** Empties everything, as the app starts and as a session ends. */
export function emptyTemporaryFiles(): void {
  emptyAnswers();
  empty(OUTGOING);
  emptyOpenedFiles();
}

/** Which round of opened files the phone holds; what shows a file reads it again in the next one. */
export const useOpenedRound = (): number =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => round,
  );
