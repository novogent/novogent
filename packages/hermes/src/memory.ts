import { z } from "zod";

import { HermesApiError, type HermesApi } from "./api";
import type { HermesHub } from "./hub";
import { refreshPromptsAfterSave } from "./profiles";

/**
 * A profile's built-in memory over the Hermes HTTP API: the `MEMORY.md` notes about the work and
 * the `USER.md` notes about the people it works with, one entry per `§` section, as the learning
 * graph lists them (`/api/learning/graph`). Edits and deletes go through `/api/learning/node`,
 * which takes Hermes's memory tool lock, and a whole reset through `/api/memory/reset`. Hermes
 * reads memory into a session's instructions once, at its start, and a Bot Chat runs on, so each
 * change asks every continuing session to read it again on its next turn.
 */

/** Which file an entry lives in: `memory` is `MEMORY.md`, `profile` is `USER.md`. */
export type MemoryFile = "memory" | "profile";

export interface MemoryEntry {
  /**
   * Hermes's node id, `memory:<file>:<index>:<fingerprint>`. The fingerprint is a digest of the
   * entry's text, so Hermes refuses a write to an entry that changed since it was read.
   */
  id: string;
  file: MemoryFile;
  text: string;
}

export interface MemorySettings {
  /** Whether Hermes keeps and injects each file for this profile (`memory.*_enabled`). */
  on: Record<MemoryFile, boolean>;
  /** The character budget of each file (`memory.memory_char_limit`, `memory.user_char_limit`). */
  limit: Record<MemoryFile, number | null>;
  /** The external memory service configured for this profile, or null for the built-in one. */
  provider: string | null;
}

/** Hermes joins a file's entries with this; a budget counts the joined text. */
export const MEMORY_ENTRY_DELIMITER = "\n§\n";

/** The learning graph cuts each card's body to this many characters; longer ones are read whole. */
const GRAPH_BODY_CHARS = 1200;

const memoryCardSchema = z.object({
  source: z.enum(["memory", "profile"]),
  body: z.string(),
  fingerprint: z.string().regex(/^[0-9a-f]{12}$/),
});

const graphNodeSchema = z.object({
  id: z.string(),
  kind: z.string(),
  createdBy: z.string().nullish(),
});

const learningGraphSchema = z.object({
  nodes: z.array(graphNodeSchema),
  memory: z.array(memoryCardSchema),
});

export interface LearningGraph {
  /** Memory entries in Hermes's order (`MEMORY.md` first); a long entry's text is cut short. */
  cards: (MemoryEntry & { clipped: boolean })[];
  /** Who started each learned skill: `agent` (the Bot itself) or `learn` (a person taught it). */
  skillAuthors: Map<string, string>;
}

/** The profile's learning graph: its memory entries and the skills it learned. */
export async function readLearningGraph(api: HermesApi, profile: string): Promise<LearningGraph> {
  const graph = await api.request("GET", "/api/learning/graph", {
    profile,
    schema: learningGraphSchema,
  });
  const skillAuthors = new Map<string, string>();
  for (const node of graph.nodes) {
    if (node.kind === "skill" && node.createdBy) skillAuthors.set(node.id, node.createdBy);
  }
  return {
    cards: graph.memory.map((card, index) => ({
      id: `memory:${card.source}:${index}:${card.fingerprint}`,
      file: card.source,
      text: card.body.trim(),
      clipped: Array.from(card.body).length >= GRAPH_BODY_CHARS,
    })),
    skillAuthors,
  };
}

const settingsSchema = z.object({
  memory: z
    .object({
      memory_enabled: z.union([z.boolean(), z.string(), z.number()]).nullish(),
      user_profile_enabled: z.union([z.boolean(), z.string(), z.number()]).nullish(),
      memory_char_limit: z.number().int().positive().nullish(),
      user_char_limit: z.number().int().positive().nullish(),
      provider: z.string().nullish(),
    })
    .nullish(),
});

const nodeDetailSchema = z.object({ ok: z.literal(true), content: z.string() });
const okSchema = z.object({ ok: z.literal(true) });
const resetSchema = z.object({ ok: z.literal(true), deleted: z.array(z.string()) });

/** Hermes reads a missing switch as on, and accepts the YAML spellings of a boolean. */
function truthy(value: boolean | string | number | null | undefined): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === "boolean") return value;
  return !["0", "false", "no", "off", ""].includes(String(value).trim().toLowerCase());
}

/** Every entry with its whole text, and the profile's memory settings. */
export async function readMemory(
  api: HermesApi,
  profile: string,
): Promise<{ entries: MemoryEntry[]; settings: MemorySettings }> {
  const [entries, config] = await Promise.all([
    readWholeEntries(api, profile),
    api.request("GET", "/api/config", { profile, schema: settingsSchema }),
  ]);
  const memory = config.memory;
  return {
    entries,
    settings: {
      on: { memory: truthy(memory?.memory_enabled), profile: truthy(memory?.user_profile_enabled) },
      limit: {
        memory: memory?.memory_char_limit ?? null,
        profile: memory?.user_char_limit ?? null,
      },
      provider: memory?.provider?.trim() || null,
    },
  };
}

/**
 * The entries with their whole text. A long entry the Bot changes between the graph and its own
 * read is refused as changed; the graph is read once more then, since the Bot writes rarely.
 */
async function readWholeEntries(api: HermesApi, profile: string): Promise<MemoryEntry[]> {
  for (let attempt = 0; ; attempt += 1) {
    const graph = await readLearningGraph(api, profile);
    try {
      return await Promise.all(
        graph.cards.map(async ({ clipped, ...entry }) =>
          clipped ? { ...entry, text: await readMemoryEntry(api, profile, entry.id) } : entry,
        ),
      );
    } catch (error) {
      if (!(error instanceof MemoryEntryChangedError) || attempt > 0) throw error;
    }
  }
}

/** The whole text of one entry. */
export async function readMemoryEntry(api: HermesApi, profile: string, id: string) {
  const detail = await api
    .request("GET", "/api/learning/node", { profile, query: { id }, schema: nodeDetailSchema })
    .catch(memoryRefusal);
  return detail.content.trim();
}

/** Replaces one entry's text; refused when the entry changed or the file's budget would overflow. */
export async function editMemoryEntry(
  hub: HermesHub,
  profile: string,
  id: string,
  text: string,
): Promise<void> {
  await hub.api
    .request("PUT", "/api/learning/node", {
      profile,
      body: { id, content: text },
      schema: okSchema,
    })
    .catch(memoryRefusal);
  await refreshPromptsAfterSave(hub, profile);
}

/** Removes one entry; refused when it changed since it was read. */
export async function forgetMemoryEntry(hub: HermesHub, profile: string, id: string) {
  await hub.api
    .request("DELETE", "/api/learning/node", { profile, body: { id }, schema: okSchema })
    .catch(memoryRefusal);
  await refreshPromptsAfterSave(hub, profile);
}

/** Deletes both memory files of the profile. Hermes keeps no copy. */
export async function forgetAllMemory(hub: HermesHub, profile: string): Promise<void> {
  await hub.api.request("POST", "/api/memory/reset", {
    profile,
    body: { target: "all" },
    schema: resetSchema,
  });
  await refreshPromptsAfterSave(hub, profile);
}

/** The entry is gone or its text changed since it was read (Hermes: "stale", "not found"). */
export class MemoryEntryChangedError extends Error {
  override name = "MemoryEntryChangedError";
}

/** The new text would put the file over its character budget (Hermes: `over_budget`). */
export class MemoryFullError extends Error {
  override name = "MemoryFullError";
}

// Hermes's learning mutations answer a refusal with a message only, no code; these are its words
// at 0.23.4 (agent/learning_mutations.py and the memory store's budget check).
const FULL = /would put memory at/i;
const CHANGED = /stale|not found|out of range|bad memory node id/i;

const refusalSchema = z.object({ detail: z.string() });

function memoryRefusal(error: unknown): never {
  if (error instanceof HermesApiError && (error.status === 400 || error.status === 404)) {
    const refusal = refusalSchema.safeParse(error.detail);
    const detail = refusal.success ? refusal.data.detail : "";
    if (FULL.test(detail)) throw new MemoryFullError(detail);
    if (CHANGED.test(detail)) throw new MemoryEntryChangedError(detail);
  }
  throw error;
}
