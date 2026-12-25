import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { access, mkdir, readdir, readFile, realpath, rm, stat, writeFile } from "node:fs/promises";
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from "node:path";

import { z } from "zod";

import type { HermesHub } from "./hub";
import { assertProfileName } from "./profile-name";
import { isChangesScript, isUntouched, removeChanges, scriptsFolders } from "./routine-changes";
import { isEventsScript, readEvents, removeEvents } from "./routine-events";
import type { CronJob } from "./routines";

// A routine's check is Hermes's pre-run script (user-guide/features/cron.md): a file under the
// profile's `scripts/` that runs before the Bot. Its output is handed to the Bot, and a last line
// of `{"wakeAgent": false}` ends the run without waking the Bot. Hermes takes a file there, never
// a command line, so Novogent writes a small wrapper that runs a file of the working folder with
// fixed arguments. The wrapper's second line says what it runs, so a routine reads back as it was set.
//
// It runs on the host whatever place the Bot's commands have, and every Bot writes the working
// folder, so the wrapper runs only what an owner set: the file and whatever an interpreter may load
// from beside it, such as a `json.py` that Python would take for its own. A copy would not do: a
// script finds the folder it works on from its own path. Two limits stay: a file the script names in
// another folder, and one swapped between the comparison and the start.

/** What a routine runs before its Bot: a file of the working folder and its arguments. */
export interface RoutineCheck {
  /** The file's path from the working folder's root, or the script's name when Novogent did not write it. */
  file: string;
  args: string[];
  /** Whether Novogent wrote the script, so the routine's page can change it. */
  managed: boolean;
  /** Whether the file, or one beside it, is no longer what was set, so the check does not run. */
  changed: boolean;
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
const markSchema = z.object({
  file: z.string().min(1),
  args: z.array(z.string()),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
});

const quote = (text: string) => `'${text.replaceAll("'", `'\\''`)}'`;
const sha256 = (content: string | Uint8Array) => createHash("sha256").update(content).digest("hex");
const wrapperName = (body: string) => `novogent-check-${sha256(body).slice(0, 16)}.sh`;

// Formats no interpreter loads by itself: what a check keeps beside it may change. Node reads
// `package.json` to choose what it loads, so that one is held too.
const DATA = ["csv", "json", "log", "md", "rst", "toml", "tsv", "txt", "yaml", "yml"];
const DATA_NAME = new RegExp(`(?:^\\.DS_Store|\\.(?:${DATA.join("|")}))$`, "i");
const isData = (name: string) => DATA_NAME.test(name) && name.toLowerCase() !== "package.json";
/** `isData`, turned around, as `find` says it. */
const FIND_HELD = `! -type d ! \\( \\( -iname .DS_Store${DATA.map((each) => `-o -iname '*.${each}'`).join(" ")} \\) ! -iname package.json \\)`;

const HELD_FILES = 200;
const HELD_BYTES = 8 << 20;
const FOLDER_ENTRIES = 5000;

/** What a check runs with: the files beside it, as the lines `shasum -c` reads, and what must stay absent. */
interface Held {
  files: string[];
  absent: string[];
}

const digestOf = ({ files }: Held) => sha256(files.join("\n"));

async function filesIn(folder: string): Promise<string[] | null> {
  const files: string[] = [];
  let bytes = 0;
  let seen = 0;
  const walk = async (rel: string): Promise<boolean> => {
    for (const entry of await readdir(join(folder, rel), { withFileTypes: true })) {
      const path = `${rel}/${entry.name}`;
      if (++seen > FOLDER_ENTRIES) return false;
      if (entry.isDirectory()) {
        if (!(await walk(path))) return false;
        continue;
      }
      if (isData(entry.name)) continue;
      // `shasum` escapes a backslash or a line break in a name, and a link leads out of the folder.
      if (!entry.isFile() || /[\\\r\n]/.test(path)) return false;
      bytes += (await stat(join(folder, path))).size;
      if (files.length >= HELD_FILES || bytes > HELD_BYTES) return false;
      files.push(`${sha256(await readFile(join(folder, path)))}  ${path}`);
    }
    return true;
  };
  return (await walk(".")) ? files.sort() : null;
}

/** What `target` runs with now; null when its folder cannot be held to it. */
async function heldWith(root: string, target: string): Promise<Held | null> {
  const folder = dirname(target);
  // Everything lies beside a file of the working folder's root, and all of it changes every day.
  if (folder === root) return null;
  const node =
    RUNNER[extname(target).toLowerCase()] === "node" ||
    /^#!.*\bnode\b/.test(await readFile(target, "utf8"));
  const absent: string[] = [];
  // Node also looks for a package in each folder above the file.
  for (let above = folder; node && above !== root;) {
    above = dirname(above);
    absent.push(join(above, "node_modules"));
  }
  const present = await Promise.all(
    absent.map((path) =>
      access(path).then(
        () => true,
        () => false,
      ),
    ),
  );
  if (present.includes(true)) return null;
  const files = await filesIn(folder);
  return files && { files, absent };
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
    isData(target) ||
    (!runner &&
      !(await access(target, constants.X_OK).then(
        () => true,
        () => false,
      )))
  ) {
    throw new CheckRefused("The file cannot be run.");
  }
  const file = relative(root, target).split(sep).join("/");
  const command = [runner, quote(target), ...check.args.map(quote)].filter(Boolean).join(" ");
  const held = await heldWith(root, target);
  if (!held) {
    throw new CheckRefused(
      "Keep the file in a folder of its own inside the working folder, with only what it loads and no links. A Node file's packages go in that folder too, not above it.",
    );
  }
  const body = [
    "#!/usr/bin/env bash",
    `${MARK}${JSON.stringify({ file, args: check.args, sha256: digestOf(held) })}`,
    "# Written by Novogent for a routine's check. Change the routine, not this file.",
    // Python would add files of its own beside the ones that are held.
    "export PYTHONDONTWRITEBYTECODE=1",
    // Every macOS has shasum; a small Linux has sha256sum alone.
    "same() { if command -v shasum; then shasum -a 256 -c; else sha256sum -c; fi >/dev/null 2>&1; }",
    `cd ${quote(dirname(target))} || exit 1`,
    // The held files as they were and no other: the comparison alone would miss an added one.
    `count=$(find . ${FIND_HELD} -print0 | LC_ALL=C tr -dc '\\000' | wc -c)`,
    `if ${held.absent.map((path) => `[ -e ${quote(path)} ] || `).join("")}[ "$count" -ne ${held.files.length} ] || ! same <<'HELD'`,
    ...held.files,
    "HELD",
    "then",
    '  echo "The file of this check, or one beside it, changed after it was set. An owner sets the check again to run it as it is now." >&2',
    "  exit 1",
    "fi",
    `cd ${quote(root)} && exec ${command}`,
    "",
  ].join("\n");
  const folder = (await scriptsFolders(hub)).get(profile);
  if (!folder) throw new Error(`Hermes lists no home for the profile ${profile}`);
  const script = wrapperName(body);
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, script), body, { mode: 0o755 });
  return { script, workdir: root };
}

/**
 * What each job runs before its Bot. Novogent's own scripts, which wait for changes or for something
 * at a connected app, are none of these.
 * The jobs in a combined listing may share an id across profiles.
 */
export async function checksOf(
  hub: HermesHub,
  jobs: readonly CronJob[],
): Promise<Map<CronJob, RoutineCheck>> {
  const found = new Map<CronJob, RoutineCheck>();
  const scripted = jobs.filter((job) => job.script);
  if (scripted.length === 0) return found;
  const folders = await scriptsFolders(hub);
  const root = hub.workspace ? await realpath(resolve(hub.workspace)).catch(() => null) : null;
  await Promise.all(
    scripted.map(async (job) => {
      const script = job.script ?? "";
      const foreign = { file: script, args: [], managed: false, changed: false };
      const folder = folders.get(job.profile);
      if (folder && isChangesScript(script) && (await isUntouched(folder, script))) return;
      if (folder && isEventsScript(script) && (await readEvents(folder, script))) return;
      if (!folder || !NAME.test(script)) return void found.set(job, foreign);
      const text = await readFile(join(folder, script), "utf8").catch(() => "");
      // The name is made from the content, so a file somebody else wrote under it is not Novogent's.
      if (wrapperName(text) !== script) return void found.set(job, foreign);
      const line = text.split("\n").find((each) => each.startsWith(MARK));
      let mark: unknown = null;
      try {
        mark = line ? JSON.parse(line.slice(MARK.length)) : null;
      } catch {
        mark = null;
      }
      const parsed = markSchema.safeParse(mark);
      if (!parsed.success) return void found.set(job, foreign);
      const { file, args } = parsed.data;
      const now = root && (await heldWith(root, resolve(root, file)).catch(() => null));
      const changed = !now || digestOf(now) !== parsed.data.sha256;
      found.set(job, { file, args, managed: true, changed });
    }),
  );
  return found;
}

/** Removes a script Novogent wrote once no job of the Bot runs it any more. */
export async function dropUnusedCheck(
  hub: HermesHub,
  profile: string,
  script: string | null | undefined,
  jobs: readonly CronJob[],
): Promise<void> {
  const waits = isChangesScript(script);
  const starts = isEventsScript(script);
  const own = waits || starts || NAME.test(script ?? "");
  if (!script || !own || jobs.some((job) => job.script === script)) return;
  const folder = (await scriptsFolders(hub)).get(profile);
  if (!folder) return;
  if (waits) await removeChanges(folder, script);
  else if (starts) await removeEvents(folder, script);
  else await rm(join(folder, script), { force: true });
}
