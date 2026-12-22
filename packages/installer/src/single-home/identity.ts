import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { newBotId } from "@novogent/db/binding-schema";
import { installIdSchema, PROFILE_NAME, profileDirectory } from "@novogent/hermes";
import { hermesRoot } from "@novogent/hermes/install";
import { parse } from "yaml";
import { z } from "zod";

import { inspectHome } from "../detect/hermes";
import type { Layout } from "../layout";
import { readEnvFile, type InstallState } from "../state";

/** Why a transfer stopped; `update.unverified` in packages/i18n words each one for the person. */
export type Doubt =
  | "home"
  | "renamed"
  | "older"
  | "history"
  | "folder"
  | "database"
  | "record"
  | "changed";

/** Something the transfer could not verify, with the path, Bot or record it is about. */
export class Unverified extends Error {
  override name = "Unverified";
  readonly doubt: Doubt;
  readonly subject: string;
  constructor(doubt: Doubt, subject: string) {
    super(`Cannot verify ${subject} (${doubt})`);
    this.doubt = doubt;
    this.subject = subject;
  }
}

export function uncertain(doubt: Doubt, subject: string): never {
  throw new Unverified(doubt, subject);
}

const metadata = z.object({ previous_names: z.array(z.string()).nullish() }).nullable();
const workspace = z.object({ root: z.string().nullable() });

function regular(file: string) {
  const stat = lstatSync(file);
  if (!stat.isFile() || realpathSync(file) !== file || stat.nlink !== 1) uncertain("home", file);
  return stat;
}

/** Hermes saves a tool's result up to this long after the call the company recorded. */
const SAVED_WITHIN_MS = 10_000;
/** How close a call in another Bot's history has to be to count as the same one. */
const SAME_CALL_MS = 100;

/** When each tool ran, by tool, oldest first; without reading message text. */
function toolTimes(path: string): Map<string, number[]> {
  const times = new Map<string, number[]>();
  const file = join(path, "state.db");
  if (!existsSync(file)) return times;
  regular(file);
  const history = new DatabaseSync(file, { readOnly: true });
  try {
    history.exec("PRAGMA trusted_schema = OFF");
    const rows = history.prepare(
      "SELECT tool_name, timestamp FROM messages WHERE tool_name IS NOT NULL ORDER BY timestamp",
    );
    for (const { tool_name: tool, timestamp } of rows.iterate()) {
      if (typeof tool !== "string" || typeof timestamp !== "number") continue;
      const known = times.get(tool);
      if (known) known.push(timestamp * 1000);
      else times.set(tool, [timestamp * 1000]);
    }
  } finally {
    history.close();
  }
  return times;
}

/** Whether a sorted list holds a time within `within` of `at`. */
function near(times: readonly number[] | undefined, at: number, within: number): boolean {
  if (!times) return false;
  let low = 0;
  let high = times.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (times[middle]! < at - within) low = middle + 1;
    else high = middle;
  }
  return low < times.length && times[low]! <= at + within;
}

/**
 * A profile that took another Bot's name has none of the calls recorded under it, and that Bot's
 * history has them. Hermes can have pruned a history, so calls found nowhere prove nothing.
 */
function corroborate(source: DatabaseSync, histories: Map<string, Map<string, number[]>>) {
  const calls = new Map<string, { tool: string; at: number }[]>();
  for (const { id, bot_id, tool, at } of source
    .prepare("SELECT id, bot_id, tool, at FROM bot_action")
    .iterate()) {
    if (typeof bot_id !== "string" || typeof tool !== "string" || typeof at !== "number")
      uncertain("record", `bot_action ${String(id)}`);
    if (!histories.has(bot_id)) continue;
    const known = calls.get(bot_id);
    if (known) known.push({ tool, at });
    else calls.set(bot_id, [{ tool, at }]);
  }
  for (const [name, own] of calls) {
    const found = (history: Map<string, number[]> | undefined, within: number) =>
      own.filter(({ tool, at }) => near(history?.get(tool), at, within)).length;
    if (found(histories.get(name), SAVED_WITHIN_MS)) continue;
    for (const [other, history] of histories)
      if (other !== name && found(history, SAME_CALL_MS) * 2 >= own.length)
        uncertain("history", name);
  }
}

/** One Bot of the company: a Hermes profile now, or one deleted since that its records still name. */
export interface OriginBot {
  botId: string;
  since: number;
  folder: bigint | null;
}

/** The old server kept its own root and plugin link. The install ID is minted lazily on first discovery. */
export async function inspectOrigin(layout: Layout, state: InstallState, source: DatabaseSync) {
  const env = readEnvFile(layout.env);
  const root = hermesRoot({ home: state.hermes.home ?? undefined });
  const marker = join(layout.home, "plugin-enabled");
  const plugin = join(root, "plugins", "novogent");
  const identityFile = join(root, "install_id");
  const work = resolve(state.workspace);
  if (realpathSync(work) !== work) uncertain("home", work);
  if (
    realpathSync(root) !== root ||
    (state.hermes.mode === "separate" && root !== layout.hermesHome) ||
    (env.HERMES_HOME && env.HERMES_HOME !== root) ||
    (env.NOVOGENT_WORKSPACE && resolve(env.NOVOGENT_WORKSPACE) !== work) ||
    readFileSync(marker, "utf8").trim() !== `${root}\n${join(layout.current, "hermes-plugin")}` ||
    realpathSync(plugin) !== realpathSync(join(layout.current, "hermes-plugin"))
  )
    uncertain("home", root);
  regular(identityFile);
  const identity = installIdSchema.parse(readFileSync(identityFile, "utf8").trim());
  const descriptor = join(root, "novogent", "workspace.json");
  if (
    existsSync(descriptor) &&
    workspace.parse(JSON.parse(readFileSync(descriptor, "utf8"))).root !== work
  )
    uncertain("home", descriptor);
  const names = inspectHome(root).profiles;
  const folders = join(work, "bots");
  if (!names.includes("default")) uncertain("home", root);
  if (existsSync(folders) && realpathSync(folders) !== folders) uncertain("folder", folders);
  // A person or their system can keep other things here, such as macOS's .DS_Store.
  const entries = new Map<string, bigint>();
  if (existsSync(folders))
    for (const name of readdirSync(folders)) {
      if (!PROFILE_NAME.test(name)) continue;
      const stat = lstatSync(join(folders, name), { bigint: true });
      if (stat.isSymbolicLink()) uncertain("folder", join(folders, name));
      if (stat.isDirectory()) entries.set(name, stat.ino);
    }
  const enabled = Math.floor(regular(marker).birthtimeMs);
  const profiles = new Map<string, OriginBot & { proof: string }>();
  const histories = new Map<string, Map<string, number[]>>();
  const proofs = new Set<string>();
  for (const name of names) {
    const directory = await profileDirectory(root, name);
    if (!directory || profiles.has(name) || proofs.has(directory.proof))
      uncertain("home", join(root, "profiles", name));
    const { path, proof } = directory;
    proofs.add(proof);
    regular(join(path, "config.yaml"));
    const yaml = join(path, "profile.yaml");
    if (existsSync(yaml)) {
      regular(yaml);
      if (metadata.parse(parse(readFileSync(yaml, "utf8")))?.previous_names?.length)
        uncertain("renamed", name);
    }
    const since = Math.max(Math.floor(lstatSync(path).birthtimeMs), enabled);
    if (since <= 0 || since > Date.now()) uncertain("home", path);
    histories.set(name, toolTimes(path));
    const folder = entries.get(name) ?? null;
    if (folder !== null && lstatSync(join(folders, name)).birthtimeMs < since)
      uncertain("older", join(folders, name));
    profiles.set(name, { botId: newBotId(), proof, since, folder });
  }
  corroborate(source, histories);
  // Filled by the records that name a Bot no profile is left of.
  const retired = new Map<string, OriginBot>();
  return { identity, root, folders, entries, profiles, retired };
}

export type Origin = Awaited<ReturnType<typeof inspectOrigin>>;
