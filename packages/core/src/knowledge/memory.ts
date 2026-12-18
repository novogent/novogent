import type { MemoryEntry, MemoryKind, MemoryOverview } from "@novogent/api/schemas/memory";

/** The kinds in the order a screen shows them: about the work, then about people. */
export const MEMORY_KINDS = ["work", "people"] as const satisfies readonly MemoryKind[];

/** A kind's room is "nearly full" from this share of its budget on. */
const NEARLY_FULL = 0.9;

/** Characters the way Hermes counts them: code points, not UTF-16 units. */
export function memoryLength(text: string): number {
  return Array.from(text).length;
}

/**
 * An entry's identity across reads. Hermes's id also carries the entry's position, which moves
 * whenever an earlier entry goes; the file and the digest of the text stay.
 */
export function memoryEntryKey(id: string): string {
  const [, file, , fingerprint] = id.split(":");
  return `${file}:${fingerprint}`;
}

/** The entries of each kind, in Hermes's order. */
export function groupMemory(entries: readonly MemoryEntry[]): Record<MemoryKind, MemoryEntry[]> {
  const groups: Record<MemoryKind, MemoryEntry[]> = { work: [], people: [] };
  for (const entry of entries) groups[entry.kind].push(entry);
  return groups;
}

export type RoomLevel = "plenty" | "nearlyFull" | "full";

/** How full a kind's budget is; a kind without a known budget always has room. */
export function roomLevel(used: number, limit: number | null): RoomLevel {
  if (limit === null) return "plenty";
  if (used >= limit) return "full";
  return used >= limit * NEARLY_FULL ? "nearlyFull" : "plenty";
}

/** The share of the budget in use, 0 to 1, or null when Hermes reports no budget. */
export function roomShare(used: number, limit: number | null): number | null {
  return limit === null ? null : Math.min(1, used / limit);
}

/**
 * Whether `text` fits in place of `entry`, and by how many characters it would overflow. Hermes
 * checks the same budget on the replaced text and refuses an edit over it.
 */
export function roomAfterEdit(
  overview: MemoryOverview,
  entry: MemoryEntry,
  text: string,
): { fits: boolean; over: number } {
  const room = overview.room[entry.kind];
  if (room.limit === null) return { fits: true, over: 0 };
  const next = room.used - memoryLength(entry.text) + memoryLength(text.trim());
  const over = next - room.limit;
  return { fits: over <= 0, over: Math.max(0, over) };
}

/**
 * The chat message that asks a Bot to remember something. Hermes has no way to add an entry from
 * outside; the Bot saves it with its own memory tool. Text sent to a Bot stays English.
 */
export function rememberRequest(text: string): string {
  const clean = text.trim();
  return `Please remember this: ${/[.!?…]$/.test(clean) ? clean : `${clean}.`}`;
}
