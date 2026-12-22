/** The part of a key-value store this needs: the web's localStorage fits it. */
export interface PersonStorage {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const PERSON = "novogent:person";
/** What one person wrote, said, saw or opened here; how the app looks and sounds stays the device's. */
const THEIRS = [
  "novogent:draft:",
  "novogent:spoken:",
  "novogent:roster:",
  "novogent:groups:seen",
  "novogent:palette-recent",
];

/**
 * Keeps what a device stores for one person from the next one to sign in on it: unsent messages,
 * spoken words and the pages they opened are removed once somebody else signs in, and are still
 * there when the same person comes back.
 */
export function keepStorageFor(storage: PersonStorage | null, userId: string): void {
  try {
    if (!storage || storage.getItem(PERSON) === userId) return;
    const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index));
    // A device that never named its person was used before this was kept, and by whom is unknown.
    for (const key of keys)
      if (key && THEIRS.some((prefix) => key.startsWith(prefix))) storage.removeItem(key);
    storage.setItem(PERSON, userId);
  } catch {
    // Storage that refuses keeps nothing for anyone.
  }
}
