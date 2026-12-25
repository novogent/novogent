import { randomBytes } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { z } from "zod";

import type { HermesHub } from "./hub";
import { assertProfileName } from "./profile-name";

// A routine that runs only after changes has a pre-run script like a check does, but one of
// Novogent's own: it loads `changes.py` of Novogent's Hermes plugin, which compares the board, the
// working folder and the goals with the last completed run. The plugin keeps what it compares with
// beside the script, under the same name, so each routine has a file of its own.

const NAME = /^novogent-changes-[0-9a-f]{16}\.py$/;
const FOLDER = /^FOLDER = (".*")$/m;
const profilesSchema = z.object({
  profiles: z.array(z.object({ name: z.string(), path: z.string().nullish() })),
});

/** Each profile's `scripts/`, where Hermes takes a routine's pre-run script from. */
export async function scriptsFolders(hub: HermesHub): Promise<Map<string, string>> {
  const { profiles } = await hub.api.request("GET", "/api/profiles", { schema: profilesSchema });
  return new Map(
    profiles.flatMap((row) => (row.path ? [[row.name, join(row.path, "scripts")] as const] : [])),
  );
}

const body = (folder: string) =>
  [
    "# Written by Novogent for a routine that runs only after changes. Change the routine, not this file.",
    "import runpy",
    "",
    "from hermes_constants import get_default_hermes_root",
    "",
    `FOLDER = ${folder}`,
    'plugin = get_default_hermes_root() / "plugins" / "novogent" / "changes.py"',
    'runpy.run_path(str(plugin))["check"](__file__, FOLDER)',
    "",
  ].join("\n");

/** Whether a job's script carries the name of one this module writes. */
export const isChangesScript = (script: string | null | undefined): script is string =>
  NAME.test(script ?? "");

/** Whether the file in `folder` is the one Novogent wrote, and not another under its name. */
export async function isUntouched(folder: string, script: string): Promise<boolean> {
  const text = await readFile(join(folder, script), "utf8").catch(() => "");
  return text === body(FOLDER.exec(text)?.[1] ?? "");
}

/** Writes the script that lets a run of the Bot go ahead only after changes; returns its name. */
export async function writeChanges(hub: HermesHub, profile: string): Promise<{ script: string }> {
  assertProfileName(profile);
  const folder = (await scriptsFolders(hub)).get(profile);
  if (!folder) throw new Error(`Hermes lists no home for the profile ${profile}`);
  const script = `novogent-changes-${randomBytes(8).toString("hex")}.py`;
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, script), body(JSON.stringify(hub.workspace ?? "")));
  return { script };
}

/** Removes the script and what the plugin kept beside it. */
export async function removeChanges(folder: string, script: string): Promise<void> {
  await rm(join(folder, script), { force: true });
  await rm(join(folder, script.replace(/\.py$/, ".json")), { force: true });
}
