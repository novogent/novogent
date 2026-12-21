import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { access, mkdir, readFile, realpath, rm, stat, writeFile } from "node:fs/promises";
import { extname, isAbsolute, join, relative, resolve, sep } from "node:path";

import { z } from "zod";

import type { HermesHub } from "./hub";
import { assertProfileName } from "./profile-name";
import type { CronJob } from "./routines";

// A routine's check is Hermes's pre-run script (user-guide/features/cron.md): a file under the
// profile's `scripts/` that runs before the Bot. Its output is handed to the Bot, and a last line
// of `{"wakeAgent": false}` ends the run without waking the Bot. Hermes takes a file there, never
// a command line, so Novogent writes a small wrapper that runs a file of the working folder with
// fixed arguments. The wrapper's second line says what it runs, so a routine reads back as it was set.

/** What a routine runs before its Bot: a file of the working folder and its arguments. */
export interface RoutineCheck {
  /** The file's path from the working folder's root, or the script's name when Novogent did not write it. */
  file: string;
  args: string[];
  /** Whether Novogent wrote the script, so the routine's page can change it. */
  managed: boolean;
}

/** The check cannot be set: the reason is one short line for the person. */
export class CheckRefused extends Error {
  override name = "CheckRefused";
}

const MARK = "# novogent-check: ";
const NAME = /^novogent-check-[0-9a-f]{16}\.sh$/;
const RUNNER: Record<string, string> = {
  ".py": "python3",
  ".js": "node",
  ".mjs": "node",
  ".cjs": "node",
  ".sh": "bash",
};
const markSchema = z.object({ file: z.string().min(1), args: z.array(z.string()) });
const profilesSchema = z.object({
  profiles: z.array(z.object({ name: z.string(), path: z.string().nullish() })),
});

const quote = (text: string) => `'${text.replaceAll("'", `'\\''`)}'`;

async function scriptsFolders(hub: HermesHub): Promise<Map<string, string>> {
  const { profiles } = await hub.api.request("GET", "/api/profiles", { schema: profilesSchema });
  return new Map(
    profiles.flatMap((row) => (row.path ? [[row.name, join(row.path, "scripts")] as const] : [])),
  );
}

/**
 * Writes the wrapper for `check` into the Bot's scripts folder and returns its file name and the
 * folder it runs from. `CheckRefused` when there is no working folder or the file is not a file
 * inside it.
 */
export async function writeCheck(
  hub: HermesHub,
  profile: string,
  check: { file: string; args: string[] },
): Promise<{ script: string; workdir: string }> {
  assertProfileName(profile);
  if (!hub.workspace) throw new CheckRefused("The company has no working folder.");
  const root = await realpath(resolve(hub.workspace));
  if (isAbsolute(check.file)) throw new CheckRefused("Name the file from the working folder.");
  const target = await realpath(resolve(root, check.file)).catch(() => null);
  const inside = target !== null && target !== root && target.startsWith(root + sep);
  if (!inside || !(await stat(target)).isFile()) {
    throw new CheckRefused("The working folder has no such file.");
  }
  const runner = RUNNER[extname(target).toLowerCase()];
  if (
    !runner &&
    !(await access(target, constants.X_OK).then(
      () => true,
      () => false,
    ))
  ) {
    throw new CheckRefused("The file cannot be run.");
  }
  const file = relative(root, target).split(sep).join("/");
  const command = [runner, quote(target), ...check.args.map(quote)].filter(Boolean).join(" ");
  const body = [
    "#!/usr/bin/env bash",
    `${MARK}${JSON.stringify({ file, args: check.args })}`,
    "# Written by Novogent for a routine's check. Change the routine, not this file.",
    `cd ${quote(root)} && exec ${command}`,
    "",
  ].join("\n");
  const folder = (await scriptsFolders(hub)).get(profile);
  if (!folder) throw new Error(`Hermes lists no home for the profile ${profile}`);
  const script = `novogent-check-${createHash("sha256").update(body).digest("hex").slice(0, 16)}.sh`;
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, script), body, { mode: 0o755 });
  return { script, workdir: root };
}

/** The jobs in a combined listing may share an id across profiles. */
export async function checksOf(
  hub: HermesHub,
  jobs: readonly CronJob[],
): Promise<Map<CronJob, RoutineCheck>> {
  const found = new Map<CronJob, RoutineCheck>();
  const scripted = jobs.filter((job) => job.script);
  if (scripted.length === 0) return found;
  const folders = await scriptsFolders(hub);
  await Promise.all(
    scripted.map(async (job) => {
      const script = job.script ?? "";
      const foreign = { file: script, args: [], managed: false };
      const folder = folders.get(job.profile);
      if (!folder || !NAME.test(script)) return void found.set(job, foreign);
      const text = await readFile(join(folder, script), "utf8").catch(() => "");
      const line = text.split("\n").find((each) => each.startsWith(MARK));
      let mark: unknown = null;
      try {
        mark = line ? JSON.parse(line.slice(MARK.length)) : null;
      } catch {
        mark = null;
      }
      const parsed = markSchema.safeParse(mark);
      found.set(job, parsed.success ? { ...parsed.data, managed: true } : foreign);
    }),
  );
  return found;
}

/** Removes a wrapper Novogent wrote once no job of the Bot runs it any more. */
export async function dropUnusedCheck(
  hub: HermesHub,
  profile: string,
  script: string | null | undefined,
  jobs: readonly CronJob[],
): Promise<void> {
  if (!script || !NAME.test(script) || jobs.some((job) => job.script === script)) return;
  const folder = (await scriptsFolders(hub)).get(profile);
  if (folder) await rm(join(folder, script), { force: true });
}
