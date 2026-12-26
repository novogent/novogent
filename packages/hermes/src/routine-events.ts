import { randomBytes } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { z } from "zod";

import type { HermesHub } from "./hub";
import { assertProfileName } from "./profile-name";
import { scriptsFolders } from "./routine-changes";

// A routine that starts when something came in at a connected app has a pre-run script of
// Novogent's own: it loads `events.py` of Novogent's Hermes plugin, which reads the app without a
// model and ends the run when nothing came. The script holds what to look for. The plugin keeps what
// it saw beside it, so a routine that looks for something else gets a new script and starts afresh.

const NAME = /^novogent-events-[0-9a-f]{16}\.py$/;
const SPEC = /^SPEC = (".*")$/m;
/** A connector read may take 90 seconds in Hermes. */
const READ_TIMEOUT_MS = 100_000;

const specSchema = z.looseObject({ kind: z.string(), set: z.number() });
/** Hermes's answer about the app: a sign-in it needs, or anything else that kept it from reading. */
const causeSchema = z.enum(["signIn", "unreadable"]);
const stateSchema = z.object({
  trouble: z
    .object({ cause: causeSchema, times: z.number().int().min(1), at: z.number() })
    .nullish(),
  calls: z
    .array(
      z.object({
        id: z.number(),
        at: z.number(),
        event: z.string(),
        outcome: z.enum(["started", "joined", "skipped", "undelivered", "limited"]),
        reason: z.enum(["rule", "condition", "signIn", "unreadable"]).nullable(),
        times: z.number().int().min(1),
      }),
    )
    .default([]),
});
export type EventState = z.infer<typeof stateSchema>;

export interface EventScript {
  /** What it looks for, as it was written. */
  spec: Record<string, unknown>;
  state: EventState;
}

const previewSchema = z.union([
  z.object({ trouble: causeSchema }),
  z.object({
    count: z.number().int().nullable(),
    titles: z.array(z.string()),
    more: z.boolean(),
  }),
]);
export type EventPreview = z.infer<typeof previewSchema>;

const body = (spec: string) =>
  [
    "# Written by Novogent for a routine that starts by itself. Change the routine, not this file.",
    "import json",
    "import runpy",
    "",
    "from hermes_constants import get_default_hermes_root",
    "",
    `SPEC = ${spec}`,
    'plugin = get_default_hermes_root() / "plugins" / "novogent" / "events.py"',
    'runpy.run_path(str(plugin))["check"](__file__, json.loads(SPEC))',
    "",
  ].join("\n");

const besideOf = (script: string) => script.replace(/\.py$/, ".json");

/** Whether a job's script carries the name of one this module writes. */
export const isEventsScript = (script: string | null | undefined): script is string =>
  NAME.test(script ?? "");

const readState = async (folder: string, script: string): Promise<EventState> => {
  try {
    const held: unknown = JSON.parse(await readFile(join(folder, besideOf(script)), "utf8"));
    return stateSchema.parse(held);
  } catch {
    // Nothing is there before the first look.
    return { calls: [] };
  }
};

/** What the script in `folder` looks for and saw; null for one Novogent did not write. */
export async function readEvents(folder: string, script: string): Promise<EventScript | null> {
  const text = await readFile(join(folder, script), "utf8").catch(() => "");
  const line = SPEC.exec(text)?.[1];
  if (!line || text !== body(line)) return null;
  try {
    const written: unknown = JSON.parse(line);
    const spec = specSchema.safeParse(typeof written === "string" ? JSON.parse(written) : null);
    if (!spec.success) return null;
    const { set: _set, ...rest } = spec.data;
    return { spec: rest, state: await readState(folder, script) };
  } catch {
    return null;
  }
}

/** Writes the script that starts a run of the Bot for what `spec` names, from now on. */
export async function writeEvents(
  hub: HermesHub,
  profile: string,
  spec: Record<string, unknown>,
): Promise<{ script: string }> {
  assertProfileName(profile);
  const folder = (await scriptsFolders(hub)).get(profile);
  if (!folder) throw new Error(`Hermes lists no home for the profile ${profile}`);
  const script = `novogent-events-${randomBytes(8).toString("hex")}.py`;
  const held = JSON.stringify({ ...spec, set: Math.floor(Date.now() / 1000) });
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, script), body(JSON.stringify(held)));
  return { script };
}

/** Forgets the reads that failed, for a routine turned on again; what it saw stays. */
export async function forgetTrouble(
  hub: HermesHub,
  profile: string,
  script: string,
): Promise<void> {
  const folder = (await scriptsFolders(hub)).get(profile);
  if (!folder) return;
  const file = join(folder, besideOf(script));
  const text = await readFile(file, "utf8").catch(() => null);
  if (text === null) return;
  const { trouble, ...held } = z
    .looseObject({ trouble: z.unknown().optional() })
    .parse(JSON.parse(text));
  if (trouble) await writeFile(file, JSON.stringify(held));
}

/** Removes the script and what the plugin kept beside it. */
export async function removeEvents(folder: string, script: string): Promise<void> {
  await rm(join(folder, script), { force: true });
  await rm(join(folder, besideOf(script)), { force: true });
}

/** What the last seven days would have started for the Bot, read without a model. */
export function previewEvents(
  hub: HermesHub,
  profile: string,
  spec: Record<string, unknown>,
): Promise<EventPreview> {
  assertProfileName(profile);
  return hub.api.request("POST", "/api/plugins/novogent/routines/events/preview", {
    body: { profile, spec },
    schema: previewSchema,
    timeoutMs: READ_TIMEOUT_MS,
  });
}
