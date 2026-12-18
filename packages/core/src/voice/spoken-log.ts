import type { TimelineEntry } from "../chat/timeline.ts";

/** The part of a key-value store the log needs: the web's localStorage fits it. */
export interface SpokenLogStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

interface Said {
  text: string;
  at: number;
}

const key = (botId: string) => `novogent:spoken:${botId}`;
/** Enough for weeks of calls; older marks fall off. */
const KEPT = 200;
/** A spoken message lands in the history within this of when it was said. */
const NEAR_MS = 10 * 60_000;

const same = (a: string, b: string) =>
  a.trim().replace(/\s+/g, " ") === b.trim().replace(/\s+/g, " ");

function read(storage: SpokenLogStorage | null, botId: string): Said[] {
  try {
    const raw = storage?.getItem(key(botId));
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((each: unknown) =>
      each &&
      typeof each === "object" &&
      "text" in each &&
      "at" in each &&
      typeof each.text === "string" &&
      typeof each.at === "number"
        ? [{ text: each.text, at: each.at }]
        : [],
    );
  } catch {
    return [];
  }
}

/**
 * The messages the person said on a call rather than typed, kept on this device: Hermes stores a
 * spoken turn as an ordinary message, so the mark that it was spoken lives where the call was.
 */
export function spokenLog(storage: SpokenLogStorage | null) {
  return {
    add(botId: string, text: string, at: number): void {
      const kept = [...read(storage, botId), { text, at }].slice(-KEPT);
      try {
        storage?.setItem(key(botId), JSON.stringify(kept));
      } catch {
        // Unwritable storage: the message just shows as typed.
      }
    },
    /** The ids of the person's messages in `entries` that were spoken. */
    spokenIn(botId: string, entries: TimelineEntry[]): Set<string> {
      const said = read(storage, botId);
      const out = new Set<string>();
      if (said.length === 0) return out;
      for (const entry of entries) {
        if (entry.kind !== "user" || entry.at === null) continue;
        const at = entry.at;
        if (said.some((each) => Math.abs(each.at - at) <= NEAR_MS && same(each.text, entry.text)))
          out.add(entry.id);
      }
      return out;
    },
  };
}
