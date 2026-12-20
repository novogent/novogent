import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { devHermesHome } from "./paths.ts";
import { requireDevHermes } from "./stack/stack.ts";

// "Novogent notes", the MCP server the fake model serves on loopback behind a key at /mcp of its own
// port; its connect scenario has a Bot install it (scripts/dev/fake-model.mjs). It keeps only the
// SHA-256 of each key it was sent, so a spec proves where a key went without ever reading one back.

/** The connection's name on a Bot. */
export const NOTES_CONNECTION = "novogent-notes";
/** The variable Hermes keeps the connection's key under in a Bot's credential store. */
export const NOTES_KEY = "MCP_NOVOGENT_NOTES_API_KEY";

export const sha256Text = (text: string) => createHash("sha256").update(text).digest("hex");

/** A made-up key, new for each use. */
export const newNotesKey = () => `nk-${randomBytes(12).toString("hex")}`;

/** The hashes of every key the connection was called with since the fake model started. */
export async function notesConnectionSeen(): Promise<string[]> {
  const response = await fetch(`http://127.0.0.1:${requireDevHermes()}/mcp/seen`, {
    signal: AbortSignal.timeout(5_000),
  });
  return ((await response.json()) as { keys: string[] }).keys;
}

/** The hash of the value a Bot's credential store holds for the connection's key, or null. */
export function storedNotesKeyHash(bot: string): string | null {
  return storedKeyHash(bot, NOTES_KEY);
}

/** The hash of the value a Bot's credential store holds under `name`, or null; never the value. */
export function storedKeyHash(bot: string, name: string): string | null {
  const line = readFileSync(join(devHermesHome, "profiles", bot, ".env"), "utf8")
    .split("\n")
    .find((each) => each.startsWith(`${name}=`));
  if (!line) return null;
  return sha256Text(line.slice(name.length + 1).replace(/^(["'])(.*)\1$/, "$2"));
}
