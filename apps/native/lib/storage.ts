import type { PersonStorage } from "@novogent/core";
import { File, Paths } from "expo-file-system";

/** What stays on the phone after the app closes: marks and looks, and nothing anyone wrote. */
const LASTING = [
  "novogent:person",
  "novogent:appearance",
  "novogent:roster:",
  "novogent:groups:seen",
  "novogent:palette-recent",
  "novogent.files.view",
  "novogent:welcome",
];

/** What names the company's Bots, chats and pages, and so goes with the sign-in. */
const SIGNED_IN = ["novogent:roster:kept", "novogent:palette-recent"];

const fileOf = (id: string) => new File(Paths.document, `workspace-${id}.json`);

function read(file: File): [string, string][] {
  try {
    const kept: unknown = file.exists ? JSON.parse(file.textSync()) : {};
    if (typeof kept !== "object" || kept === null) return [];
    return Object.entries(kept).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    );
  } catch {
    return [];
  }
}

/** How often a workspace's store ended here; one opened before the last end writes no more. */
const ends = new Map<string, number>();
const end = (id: string) => ends.set(id, (ends.get(id) ?? 0) + 1);

/** A workspace's own store on this phone. What is not `LASTING` lives in memory until it closes. */
export function storageOf(id: string): PersonStorage {
  const file = fileOf(id);
  const values = new Map(read(file));
  let saving: ReturnType<typeof setTimeout> | undefined;
  const began = ends.get(id);
  const save = (key: string) => {
    if (saving || !LASTING.some((prefix) => key.startsWith(prefix))) return;
    saving = setTimeout(() => {
      saving = undefined;
      if (began !== ends.get(id)) return;
      const lasting = [...values].filter(([each]) =>
        LASTING.some((prefix) => each.startsWith(prefix)),
      );
      try {
        file.writeSync(JSON.stringify(Object.fromEntries(lasting)));
      } catch {
        // A full phone: the marks last until the app closes.
      }
    }, 300);
  };
  return {
    get length() {
      return values.size;
    },
    key: (index) => [...values.keys()][index] ?? null,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      if (values.get(key) === value) return;
      values.set(key, value);
      save(key);
    },
    removeItem: (key) => {
      if (values.delete(key)) save(key);
    },
  };
}

/** Forgets the chat list and the pages opened, as a sign-in ends; marks and looks stay. */
export function forgetList(id: string): void {
  end(id);
  const file = fileOf(id);
  if (!file.exists) return;
  const rest = read(file).filter(([key]) => !SIGNED_IN.includes(key));
  try {
    file.writeSync(JSON.stringify(Object.fromEntries(rest)));
  } catch {
    // A full phone has no room for the marks, and the list must not stay for them.
    file.delete();
  }
}

/** Forgets everything the phone kept of a workspace. */
export function removeStorage(id: string): void {
  end(id);
  const file = fileOf(id);
  if (file.exists) file.delete();
}
