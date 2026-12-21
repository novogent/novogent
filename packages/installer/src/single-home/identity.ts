import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { newBotId } from "@novogent/db/binding-schema";
import { installIdSchema, profileDirectory } from "@novogent/hermes";
import { hermesRoot } from "@novogent/hermes/install";
import { parse } from "yaml";
import { z } from "zod";

import { inspectHome } from "../detect/hermes";
import type { Layout } from "../layout";
import { readEnvFile, type InstallState } from "../state";

export function uncertain(): never {
  throw new Error(
    "Cannot verify the original Hermes home and every Bot reference. The previous installation is required.",
  );
}

const metadata = z.object({ previous_names: z.array(z.string()).nullish() }).nullable();
const workspace = z.object({ root: z.string().nullable() });

function regular(file: string) {
  const stat = lstatSync(file);
  if (!stat.isFile() || realpathSync(file) !== file || stat.nlink !== 1) uncertain();
  return stat;
}

/** A tool name and time must identify the same history on disk, without reading message text. */
function corroborate(source: DatabaseSync, profile: string, path: string) {
  const actions = source.prepare("SELECT bot_id, tool, at FROM bot_action");
  const required = source.prepare("SELECT 1 FROM bot_action WHERE bot_id=? LIMIT 1").get(profile);
  const file = join(path, "state.db");
  if (!required && !existsSync(file)) return;
  const born = Math.floor(regular(file).birthtimeMs);
  const history = new DatabaseSync(file, { readOnly: true });
  try {
    history.exec("PRAGMA trusted_schema = OFF");
    const match = history.prepare(
      "SELECT 1 FROM messages WHERE tool_name = ? AND timestamp BETWEEN ? AND ? LIMIT 1",
    );
    let confirmed = false;
    for (const { bot_id, tool, at } of actions.iterate()) {
      if (typeof at !== "number" || typeof tool !== "string") uncertain();
      if (bot_id === profile && at < born) uncertain();
      if (!match.get(tool, (at - 100) / 1000, (at + 100) / 1000)) continue;
      if (bot_id !== profile) uncertain();
      confirmed = true;
    }
    if (required && !confirmed) uncertain();
  } finally {
    history.close();
  }
}

/** The old server kept its own root and plugin link. The install ID is minted lazily on first discovery. */
export async function inspectOrigin(layout: Layout, state: InstallState, source: DatabaseSync) {
  const env = readEnvFile(layout.env);
  const root = hermesRoot({ home: state.hermes.home ?? undefined });
  const marker = join(layout.home, "plugin-enabled");
  const plugin = join(root, "plugins", "novogent");
  const identityFile = join(root, "install_id");
  const work = resolve(state.workspace);
  if (
    realpathSync(root) !== root ||
    realpathSync(work) !== work ||
    (state.hermes.mode === "separate" && root !== layout.hermesHome) ||
    (env.HERMES_HOME && env.HERMES_HOME !== root) ||
    (env.NOVOGENT_WORKSPACE && resolve(env.NOVOGENT_WORKSPACE) !== work) ||
    readFileSync(marker, "utf8").trim() !== `${root}\n${join(layout.current, "hermes-plugin")}` ||
    realpathSync(plugin) !== realpathSync(join(layout.current, "hermes-plugin"))
  )
    uncertain();
  regular(identityFile);
  const identity = installIdSchema.parse(readFileSync(identityFile, "utf8").trim());
  const descriptor = join(root, "novogent", "workspace.json");
  if (
    existsSync(descriptor) &&
    workspace.parse(JSON.parse(readFileSync(descriptor, "utf8"))).root !== work
  )
    uncertain();
  const names = inspectHome(root).profiles;
  const folders = join(work, "bots");
  const entries = existsSync(folders) ? readdirSync(folders) : [];
  if (
    !names.includes("default") ||
    (entries.length && realpathSync(folders) !== folders) ||
    entries.some((name) => !names.includes(name))
  )
    uncertain();
  const enabled = Math.floor(regular(marker).birthtimeMs);
  const profiles = new Map<
    string,
    { botId: string; proof: string; since: number; folder: bigint | null }
  >();
  const proofs = new Set<string>();
  for (const name of names) {
    const directory = await profileDirectory(root, name);
    if (!directory || profiles.has(name) || proofs.has(directory.proof)) uncertain();
    const { path, proof } = directory;
    proofs.add(proof);
    regular(join(path, "config.yaml"));
    const yaml = join(path, "profile.yaml");
    if (existsSync(yaml)) {
      regular(yaml);
      if (metadata.parse(parse(readFileSync(yaml, "utf8")))?.previous_names?.length) uncertain();
    }
    const since = Math.max(Math.floor(lstatSync(path).birthtimeMs), enabled);
    if (since <= 0 || since > Date.now()) uncertain();
    corroborate(source, name, path);
    if (entries.includes(name)) {
      const old = join(folders, name);
      if (
        realpathSync(old) !== old ||
        !lstatSync(old).isDirectory() ||
        lstatSync(old).birthtimeMs < since
      )
        uncertain();
    }
    profiles.set(name, {
      botId: newBotId(),
      proof,
      since,
      folder: entries.includes(name) ? lstatSync(join(folders, name), { bigint: true }).ino : null,
    });
  }
  return { identity, root, folders, profiles };
}

export type Origin = Awaited<ReturnType<typeof inspectOrigin>>;
