import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { z } from "zod";

import type { HermesHub } from "./hub";
import { assertProfileName } from "./profile-name";

// The stop a budget puts on a Bot (ADR-024); its spend is `botUsage` in models.ts. Hermes has no
// spending limit. Its own stop is the ESTOP sentinel `hermes pause`
// writes in a home, which holds that home's cron, goal loops and messaging turns; a sentinel in the
// root every profile shares holds every Bot, so the main profile gets none. Novogent's plugin refuses
// a turn of a Bot whose home holds `novogent/budget-stop.json`, whatever started the turn.

/** The file Novogent's plugin reads before each turn of the profile whose home holds it. */
export const BUDGET_STOP_FILE = "budget-stop.json";
const SENTINEL = "ESTOP";
/** Marks a sentinel as Novogent's, so lifting a stop never removes one a person wrote. */
const SENTINEL_BY = "novogent-budget";
const budgetSentinel = z.object({ owner: z.literal(SENTINEL_BY) });

async function createSentinel(path: string, body: object) {
  try {
    await writeFile(path, `${JSON.stringify(body, null, 2)}\n`, { flag: "wx", mode: 0o600 });
    return true;
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "EEXIST") return false;
    throw error;
  }
}

async function ownedByBudget(path: string) {
  try {
    return budgetSentinel.safeParse(JSON.parse(await readFile(path, "utf8"))).success;
  } catch (error) {
    if (
      error instanceof SyntaxError ||
      (error instanceof Error && "code" in error && error.code === "ENOENT")
    )
      return false;
    throw error;
  }
}

const profilesSchema = z.object({
  profiles: z.array(
    z.object({ name: z.string(), path: z.string().nullish(), is_default: z.boolean().nullish() }),
  ),
});

/** The profile's home as Hermes lists it, and whether it is the root every profile shares. */
export async function profileHome(
  hub: HermesHub,
  profile: string,
): Promise<{ home: string; shared: boolean }> {
  assertProfileName(profile);
  const { profiles } = await hub.api.request("GET", "/api/profiles", { schema: profilesSchema });
  const row = profiles.find((each) => each.name === profile);
  if (!row?.path) throw new Error(`Hermes lists no home for the profile ${profile}`);
  return { home: row.path, shared: row.is_default === true };
}

/**
 * Stops a Bot's new work: the plugin's refusal file in its home, and Hermes's sentinel unless the
 * home is the shared root. Returns whether the sentinel holds its routines; when it does not, the
 * caller pauses them. A turn already running is the caller's to interrupt.
 */
export async function stopBot(
  hub: HermesHub,
  profile: string,
  reason: string,
): Promise<{ sentinel: boolean }> {
  const { home, shared } = await profileHome(hub, profile);
  const at = new Date().toISOString();
  await mkdir(join(home, "novogent"), { recursive: true, mode: 0o700 });
  await writeFile(
    join(home, "novogent", BUDGET_STOP_FILE),
    `${JSON.stringify({ reason, at }, null, 2)}\n`,
  );
  if (shared) return { sentinel: false };
  const path = join(home, SENTINEL);
  // A manual stop can end independently. Hold routines directly when it owns the sentinel.
  const created = await createSentinel(path, { engaged_at: at, reason, owner: SENTINEL_BY });
  return { sentinel: created || (await ownedByBudget(path)) };
}

/** Lifts a Bot's budget stop: the refusal file and the sentinel Novogent wrote, nothing else. */
export async function resumeBot(hub: HermesHub, profile: string): Promise<void> {
  const { home, shared } = await profileHome(hub, profile);
  await rm(join(home, "novogent", BUDGET_STOP_FILE), { force: true });
  if (shared) return;
  const sentinel = join(home, SENTINEL);
  if (await ownedByBudget(sentinel)) await rm(sentinel, { force: true });
}

// The company-wide pause is the sentinel in the root every profile shares: Hermes reads a profile's
// home and then the root, so it holds every Bot's cron, Kanban and goal dispatch and new turns, and
// lets work already running finish. `hermes pause`, `/pause` in a messaging chat and Novogent write
// the same file. A company resume can lift only the stop written for that company.

/** The company-wide pause in force: since when and by whom (`person:<id>`, `bot:<id>`), when known. */
export interface CompanyPause {
  since: string | null;
  by: string | null;
  company: string | null;
}

/** The body `hermes pause` writes, and the writer Novogent adds; Hermes reads only the first two. */
const pauseBodySchema = z.object({
  engaged_at: z.string().nullish(),
  reason: z.string().nullish(),
  by: z.string().nullish(),
  novogent_company: z.string().min(1).nullish(),
});

const roots = new WeakMap<HermesHub, string>();

/** The root every profile shares, the default profile's home; it does not move while Hermes runs. */
async function rootHome(hub: HermesHub): Promise<string> {
  const known = roots.get(hub);
  if (known) return known;
  const { profiles } = await hub.api.request("GET", "/api/profiles", { schema: profilesSchema });
  const root = profiles.find((each) => each.is_default === true)?.path;
  if (!root) throw new Error("Hermes lists no home for its default profile");
  roots.set(hub, root);
  return root;
}

/**
 * The company-wide pause in force, or null. A sentinel Hermes cannot read still pauses (Hermes
 * fails safe), so one that is empty, not JSON or unreadable is a pause of unknown origin.
 */
export async function companyPause(hub: HermesHub): Promise<CompanyPause | null> {
  // Outside the read's catch: a Hermes that cannot name its root says nothing about a pause.
  const sentinel = join(await rootHome(hub), SENTINEL);
  let body: string;
  try {
    body = await readFile(sentinel, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    return { since: null, by: null, company: null };
  }
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(body);
  } catch {
    // An empty or hand-made sentinel pauses all the same.
  }
  const read = pauseBodySchema.safeParse(parsed);
  return {
    since: read.data?.engaged_at ?? null,
    by: read.data?.by ?? null,
    company: read.data?.novogent_company ?? null,
  };
}

/**
 * Pauses every Bot's new work, naming `by` as who paused it. Returns false and leaves the sentinel
 * as it is when the company is already paused, so the pause keeps its first moment and author.
 */
export async function pauseCompany(
  hub: HermesHub,
  by: string | null,
  company: string,
): Promise<boolean> {
  const body = {
    engaged_at: new Date().toISOString(),
    reason: "paused from Novogent",
    novogent_company: company,
    ...(by ? { by } : {}),
  };
  return createSentinel(join(await rootHome(hub), SENTINEL), body);
}

/** A separate root pause continues to hold even when every company budget is clear. */
export async function resumeCompany(hub: HermesHub, company: string): Promise<boolean> {
  const prior = await companyPause(hub);
  if (!prior || prior.company !== company) return false;
  await rm(join(await rootHome(hub), SENTINEL), { force: true });
  return true;
}

/** Report the observed local state. A successful write is not evidence that the stop still holds. */
export async function reconcilePause(hub: HermesHub, company: string, paused: boolean | null) {
  if (paused === true) await pauseCompany(hub, null, company);
  if (paused === false) await resumeCompany(hub, company);
  const observed = await companyPause(hub);
  if (!observed) return "running";
  return observed.company === company ? "paused" : "independent";
}
