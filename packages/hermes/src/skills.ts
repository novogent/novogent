import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { isAbsolute, join, relative, resolve } from "node:path";
import { promisify } from "node:util";

import { z } from "zod";

import { type HermesApi, HermesApiError } from "./api";
import type { HermesHub } from "./hub";
import { hermesProcessEnv, profileFolder } from "./install";
import { readLearningGraph } from "./memory";
import { assertProfileName } from "./profile-name";
import { refreshPromptsAfterSave } from "./profiles";

/**
 * A profile's skills over the Hermes HTTP API (`/api/skills*`): every skill it can load, with when
 * it uses it, where it came from and its SKILL.md, and the skills hub: search, Hermes's
 * install-time security scan, and install into the profile.
 */

/**
 * When a Bot uses a skill: never (`skills.disabled`), when its description fits the work, or always:
 * its whole text stands in every conversation's instructions (`skills.auto_load`).
 */
export type SkillUse = "off" | "needed" | "always";

/** Hermes's own classification: hub install, bundled with Hermes, mounted folder, or local. */
export type SkillProvenance = "hub" | "bundled" | "external" | "agent";

export interface HermesSkill {
  /** The name Hermes loads the skill by; a relative path for a same-named duplicate. */
  name: string;
  description: string;
  category: string | null;
  use: SkillUse;
  /** Locked against the Bot's own edits (`hermes curator lock`). */
  locked: boolean;
  /** Observed uses, views and patches. */
  uses: number;
  provenance: SkillProvenance;
  /** `agent` when the Bot wrote it, `learn` when a person taught it (`/learn`), else null. */
  author: string | null;
}

const skillRowSchema = z.object({
  name: z.string().min(1),
  description: z.string().nullish(),
  category: z.string().nullish(),
  enabled: z.boolean(),
  locked: z.boolean().nullish(),
  usage: z.number().nonnegative().nullish(),
  provenance: z.enum(["hub", "bundled", "external", "agent"]),
});

const skillFileSchema = z.object({ content: z.string(), path: z.string().min(1) });
const toggleSchema = z.object({ ok: z.literal(true), enabled: z.boolean() });
const switchesSchema = z.object({
  // Hermes reads a list it cannot use as none.
  skills: z
    .object({
      auto_load: z.array(z.string()).nullish().catch(null),
      disabled: z.array(z.string()).nullish().catch(null),
    })
    .nullish(),
});

const readSwitches = async (api: HermesApi, profile: string) =>
  (await api.request("GET", "/api/config", { profile, schema: switchesSchema })).skills;

/** The skills the profile reads into every conversation, as its config lists them. */
const readAlways = async (api: HermesApi, profile: string): Promise<string[]> =>
  (await readSwitches(api, profile))?.auto_load ?? [];

async function writeAlways(api: HermesApi, profile: string, names: string[]): Promise<void> {
  await api.request("PUT", "/api/config", {
    profile,
    body: { config: { skills: { auto_load: names } } },
    schema: z.object({ ok: z.literal(true) }),
  });
}

/** When the profile would use a skill of this name, whether or not it can read one now. */
export async function readSkillUse(
  api: HermesApi,
  profile: string,
  name: string,
): Promise<SkillUse> {
  const switches = await readSwitches(api, profile);
  if (switches?.disabled?.includes(name)) return "off";
  return switches?.auto_load?.includes(name) ? "always" : "needed";
}

/**
 * Every skill of the profile. Who started a learned skill comes from the learning graph; when the
 * graph cannot be read the list still loads and those skills keep Hermes's plain classification.
 */
export async function listSkills(api: HermesApi, profile: string): Promise<HermesSkill[]> {
  const [rows, always, graph] = await Promise.all([
    api.request("GET", "/api/skills", { profile, schema: z.array(skillRowSchema) }),
    readAlways(api, profile),
    readLearningGraph(api, profile).catch(() => null),
  ]);
  return rows.map((row) => ({
    name: row.name,
    description: row.description?.trim() ?? "",
    category: row.category?.trim() || null,
    use: !row.enabled ? "off" : always.includes(row.name) ? "always" : "needed",
    locked: row.locked ?? false,
    uses: row.usage ?? 0,
    provenance: row.provenance,
    author: graph?.skillAuthors.get(row.name) ?? null,
  }));
}

/** The skill's SKILL.md as written, and where it is on the server's disk. */
export function readSkillFile(
  api: HermesApi,
  profile: string,
  name: string,
): Promise<{ content: string; path: string }> {
  return api.request("GET", "/api/skills/content", {
    profile,
    query: { name },
    schema: skillFileSchema,
  });
}

/** The profile has no skill of this name. */
export class SkillUnknown extends Error {
  override name = "SkillUnknown";
}

/** The profile's skill of this name; {@link SkillUnknown} when it has none. */
export async function findSkill(
  api: HermesApi,
  profile: string,
  name: string,
): Promise<HermesSkill> {
  const skill = (await listSkills(api, profile)).find((each) => each.name === name);
  if (!skill) throw new SkillUnknown(`${profile} has no skill ${name}`);
  return skill;
}

const changing = new Map<string, Promise<unknown>>();

/**
 * Runs changes under one key one after another, such as those to one profile's skills: Hermes
 * replaces a config list whole, so two at once would each write the list without the other's skill.
 */
export function inTurn<T>(key: string, work: () => Promise<T>): Promise<T> {
  const before = changing.get(key) ?? Promise.resolve();
  const next = before.then(work, work);
  changing.set(key, next);
  const done = () => {
    if (changing.get(key) === next) changing.delete(key);
  };
  next.then(done, done);
  return next;
}

/** Writes when the profile uses a skill, without asking its chats to read it. */
export async function writeSkillUse(
  api: HermesApi,
  profile: string,
  name: string,
  use: SkillUse,
): Promise<void> {
  await api.request("PUT", "/api/skills/toggle", {
    profile,
    body: { name, enabled: use !== "off" },
    schema: toggleSchema,
  });
  const always = await readAlways(api, profile);
  if (always.includes(name) === (use === "always")) return;
  const next = use === "always" ? [...always, name] : always.filter((each) => each !== name);
  await writeAlways(api, profile, next);
}

/**
 * Keeps a skill in every conversation's instructions of this profile, or out of them, where a person
 * has no switch for it: a plugin's skill, which `/api/skills` does not list.
 */
export function keepInUse(
  hub: HermesHub,
  profile: string,
  name: string,
  on: boolean,
): Promise<void> {
  return inTurn(profile, async () => {
    const always = await readAlways(hub.api, profile);
    if (always.includes(name) === on) return;
    const next = on ? [name, ...always] : always.filter((each) => each !== name);
    await writeAlways(hub.api, profile, next);
    await refreshPromptsAfterSave(hub, profile);
  });
}

/**
 * Sets when this profile uses a skill, from its continuing sessions' next turn: under the shared
 * gateway a running Bot Chat kept a switched-off skill in its instructions (0.23.4, measured).
 */
export function setSkillUse(
  hub: HermesHub,
  profile: string,
  name: string,
  use: SkillUse,
): Promise<void> {
  return inTurn(profile, async () => {
    await findSkill(hub.api, profile, name);
    await writeSkillUse(hub.api, profile, name, use);
    await refreshPromptsAfterSave(hub, profile);
  });
}

// ── The skills hub ─────────────────────────────────────────────────────────

const hubSkillSchema = z.object({
  name: z.string(),
  description: z.string().nullish(),
  source: z.string().nullish(),
  identifier: z.string().min(1),
  trust_level: z.string().nullish(),
});

export interface HubSkill {
  identifier: string;
  name: string;
  description: string;
  source: string;
  /** Hermes's trust tier: `builtin`, `trusted` or `community`. */
  trust: string;
  installed: boolean;
}

/** Skills in the hub's sources that match `query`, best trust first, marked when already installed. */
export async function searchSkillHub(
  api: HermesApi,
  profile: string,
  query: string,
): Promise<HubSkill[]> {
  const result = await api.request("GET", "/api/skills/hub/search", {
    profile,
    query: { q: query, limit: "20" },
    schema: z.object({
      results: z.array(hubSkillSchema),
      installed: z.record(z.string(), z.unknown()).nullish(),
    }),
  });
  const installed = new Set(Object.keys(result.installed ?? {}));
  return result.results.map((row) => ({
    identifier: row.identifier,
    name: row.name,
    description: row.description ?? "",
    source: row.source ?? "",
    trust: row.trust_level ?? "community",
    installed: installed.has(row.identifier),
  }));
}

const hubScanSchema = z.object({
  verdict: z.string(),
  summary: z.string().nullish(),
  policy: z.enum(["allow", "ask", "block"]),
  findings: z.array(
    z.object({ severity: z.string(), description: z.string(), file: z.string().nullish() }),
  ),
});

export interface HubScan {
  /** Hermes's install policy for this skill: install, ask a person first, or refuse. */
  policy: "allow" | "ask" | "block";
  verdict: string;
  summary: string;
  findings: { severity: string; description: string; file: string | null }[];
}

/** Hermes's install-time security scan of a hub skill, on a quarantined copy, without installing it. */
export async function scanHubSkill(
  api: HermesApi,
  profile: string,
  identifier: string,
): Promise<HubScan> {
  const result = await api
    .request("GET", "/api/skills/hub/scan", {
      profile,
      query: { identifier },
      schema: hubScanSchema,
    })
    .catch((error: unknown): z.infer<typeof hubScanSchema> => {
      // Hermes scans no skill it has revoked; its reason stands in the refusal (since 1.1.0).
      if (!(error instanceof HermesApiError && error.status === 409)) throw error;
      return { verdict: "revoked", summary: error.reason, policy: "block", findings: [] };
    });
  return {
    policy: result.policy,
    verdict: result.verdict,
    summary: result.summary ?? "",
    findings: result.findings.map((f) => ({
      severity: f.severity,
      description: f.description,
      file: f.file ?? null,
    })),
  };
}

/** Starts installing a hub skill into the profile; the result names the action to follow. */
export async function installHubSkill(
  api: HermesApi,
  profile: string,
  identifier: string,
): Promise<string> {
  const result = await api.request("POST", "/api/skills/hub/install", {
    profile,
    body: { identifier },
    schema: z.object({ name: z.string().min(1) }),
  });
  return result.name;
}

/** Where a hub install stands: still running, done, or failed with Hermes's exit code. */
export async function hubActionState(
  api: HermesApi,
  profile: string,
  action: string,
): Promise<"running" | "done" | "failed"> {
  const result = await api.request("GET", `/api/actions/${encodeURIComponent(action)}/status`, {
    profile,
    query: { lines: "1" },
    schema: z.object({ running: z.boolean().nullish(), exit_code: z.number().nullish() }),
  });
  if (result.running) return "running";
  return result.exit_code === 0 ? "done" : "failed";
}

/**
 * Hermes's skill ledger (`tools/skill_ledger.py`): every change to a profile's skills, by any actor,
 * appended to `skills/.curator_ledger.jsonl` with its before and after files, which
 * `hermes curator rollback <id>` restores. Hermes serves it to no HTTP route at 0.23.6, so the
 * server reads the file and undoes through the command.
 */
export type SkillChangeKind = "created" | "changed" | "removed" | "restored";

export interface SkillChange {
  id: string;
  at: Date;
  /** Who made it: the Bot itself, Hermes's curator (its background review), or a person. */
  actor: "agent" | "curator" | "user";
  kind: SkillChangeKind;
  skill: string;
  /** It left no skill: a removal, or a restore to before the skill was written. */
  gone: boolean;
  /** False when it touched files outside the Bot's profile, such as the company's know-how. */
  undoable: boolean;
  /** The change a restore took back. */
  restores: string | null;
}

const ledgerEntrySchema = z.object({
  id: z.string().regex(/^[a-f0-9]{6,32}$/),
  ts: z.iso.datetime({ offset: true }),
  actor: z.enum(["agent", "curator", "user"]),
  action: z.string().min(1),
  skill: z.string().min(1),
  evidence: z.object({ rollback_target: z.string().nullish() }).nullish().catch(null),
  before: z.array(z.object({ path: z.string() })).nullish(),
  after: z.array(z.object({ path: z.string() })).nullish(),
});

const REMOVING = new Set(["delete", "archive", "purge"]);

function kindOf(action: string): SkillChangeKind | null {
  if (action === "pre-rollback") return null;
  if (action === "create") return "created";
  if (action === "rollback") return "restored";
  return REMOVING.has(action) ? "removed" : "changed";
}

/** The profile's newest skill changes first, up to `limit`; none while Hermes kept no ledger. */
export async function skillChanges(
  hub: HermesHub,
  profile: string,
  limit = 20,
): Promise<SkillChange[]> {
  assertProfileName(profile);
  const home = resolve(profileFolder(hub.install, profile));
  const path = join(home, "skills", ".curator_ledger.jsonl");
  // Hermes's rollback refuses an entry with a path outside the profile it runs for.
  const inside = (file: string) => {
    const rest = relative(home, resolve(file));
    return rest !== "" && !rest.startsWith("..") && !isAbsolute(rest);
  };
  const text = await readFile(path, "utf8").catch((error: unknown) => {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return "";
    throw error;
  });
  const changes: SkillChange[] = [];
  for (const line of text.split("\n").reverse()) {
    if (changes.length >= limit) break;
    if (!line.trim()) continue;
    let raw: unknown;
    try {
      raw = JSON.parse(line);
    } catch {
      continue;
    }
    const entry = ledgerEntrySchema.safeParse(raw);
    if (!entry.success) continue;
    const { id, ts, actor, action, skill, before, after, evidence } = entry.data;
    const kind = kindOf(action);
    if (!kind) continue;
    const gone = kind === "removed" || (kind === "restored" && after?.length === 0);
    const undoable = [...(before ?? []), ...(after ?? [])].every((file) => inside(file.path));
    const restores = evidence?.rollback_target ?? null;
    changes.push({ id, at: new Date(ts), actor, kind, skill, gone, undoable, restores });
  }
  return changes;
}

const run = promisify(execFile);

/**
 * Restores the skill files one ledger entry touched to their state before it (Hermes records the
 * restore as an entry of its own), then lets the Bot's continuing chats read its skills again.
 */
export async function undoSkillChange(hub: HermesHub, profile: string, id: string): Promise<void> {
  assertProfileName(profile);
  ledgerEntrySchema.shape.id.parse(id);
  await run(hub.install.bin, ["-p", profile, "curator", "rollback", id, "--yes"], {
    env: hermesProcessEnv(hub.install),
    timeout: 60_000,
    maxBuffer: 1 << 20,
  });
  await refreshPromptsAfterSave(hub, profile);
}
