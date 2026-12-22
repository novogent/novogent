import { randomBytes } from "node:crypto";

import { memoryService, memorySpace } from "@novogent/db/schema/memory";
import { routines, type HermesHub } from "@novogent/hermes";
import {
  DEFAULT_RECALL_TOKENS,
  Honcho,
  HonchoError,
  HonchoUnreachable,
  createWorkspaceKey,
  keyScopeProblem,
  signedWith,
} from "@novogent/memory";
import { eq } from "drizzle-orm";

import { freshBots } from "../bot-record";
import { BindingError } from "../company/bindings";
import { profileName } from "../company/identity";
import { REVIEW_PROMPT, setByOwners } from "./review";
import { directoryParts, type CompanySource } from "../company/installations";
import { runProfile } from "../company/profile-dispatch";
import type { makeBot } from "../company/provision";
import {
  COMPANY_SPACE,
  MEMORY_ROW,
  PRIVATE_SPACE,
  readMemoryRow,
  readMemorySpaces,
  writeMemoryFile,
} from "./runtime";

// Turning memory on and off for the installation (ADR-026): the connection row, Novogent's memory
// provider in every Bot, and the memory Bot with its daily review.

/** The memory Bot's profile name, when it is free. */
export const MEMORY_BOT = "memory-keeper";
/** The daily review, at 03:00 in the server's time zone until the company moves it. */
const REVIEW_SCHEDULE = "0 3 * * *";
const REVIEW_NAME = "Memory review";
/** How many Bots one change works on at once; each is a Hermes call. */
const AT_ONCE = 4;
type MakeKeeper = (
  profile: string,
  progress: NonNullable<Parameters<typeof makeBot>[3]>,
) => Promise<string>;

// Two settings requests must never provision competing keepers or race a review's first creation.
const changes = new WeakMap<CompanySource["db"], Promise<void>>();
async function changeMemory<T>(source: CompanySource, run: () => Promise<T>): Promise<T> {
  const previous = changes.get(source.db);
  const gate = Promise.withResolvers<void>();
  changes.set(source.db, gate.promise);
  await previous;
  try {
    return await run();
  } finally {
    if (changes.get(source.db) === gate.promise) changes.delete(source.db);
    gate.resolve();
  }
}

/**
 * The memory Bot's instructions: who it is, and room for what the company adds on its Bot page. Its
 * steps come from the server at each session's start (`KEEPER_STEPS`), so they follow the version.
 * Bot-facing text, so English (AGENTS.md "No literal UI text").
 */
export const KEEPER_SOUL = `You are the company's memory keeper. You do not do the company's work: you keep what the company and its Bots remember correct, current and short, so every Bot recalls the right facts at the right moment.

Novogent gives you the memory keys, your review steps and your rules at the start of every conversation, as the installed version has them. What the company writes here adds to them.`;

export class MemoryNotReachable extends Error {
  override name = "MemoryNotReachable";
}

export class MemoryKeyRefused extends Error {
  override name = "MemoryKeyRefused";
}

export class MemorySpaceConflict extends Error {
  override name = "MemorySpaceConflict";
}

/** Saved rosters identify failed changes. Only verified bindings receive a provider command. */
async function setProviders(source: CompanySource, on: boolean, keeper: string | null) {
  const parts = await directoryParts(source);
  const bots = parts.flatMap(({ current, bots }) => bots.map(({ id }) => ({ id, current })));
  const failed = new Set<string>();
  let next = 0;
  const worker = async () => {
    while (next < bots.length) {
      const { id, current } = bots[next++]!;
      if (!current) failed.add(id);
      else await runProfile(source, id, { op: "memory", on }).catch(() => failed.add(id));
    }
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, bots.length) }, worker));
  if (keeper) {
    try {
      const primary = parts.find((part) => part.primary);
      if (!primary?.current) throw new BindingError("unreachable");
      const hub = await source.hermes();
      if (!on) await writeMemoryFile(hub, null).catch(() => failed.add(keeper));
      if (!primary.bots.some((bot) => bot.id === keeper) || (await source.hermes(keeper)) !== hub)
        throw new BindingError("changed");
      await ensureReview(source, hub, keeper, on);
    } catch {
      failed.add(keeper);
    }
  }
  if (parts.some((part) => !part.complete)) throw new BindingError("unreachable");
  return { failed: [...failed].sort() };
}

/** An enabled company memory provider must be installed before the Bot can be declared ready. */
export async function joinMemory(source: CompanySource, id: string): Promise<void> {
  if ((await readMemoryRow(source.db))?.enabled)
    await runProfile(source, id, { op: "memory", on: true });
}

/**
 * The memory Bot's daily review, made once; a review that already exists is kept as it is. A
 * member's routine under its name or with its words is their own, never the review.
 */
async function ensureReview(
  source: CompanySource,
  hub: HermesHub,
  botId: string,
  on: boolean,
): Promise<void> {
  const profile = profileName(hub, botId);
  const jobs = new routines.HermesRoutines(hub.api);
  const name = routines.taggedName(profile, REVIEW_NAME);
  let existing: routines.CronJob | undefined;
  for (const job of await jobs.list(profile)) {
    if (job.name !== name && job.prompt !== REVIEW_PROMPT) continue;
    if (!(await setByOwners(source, botId, job.id))) continue;
    existing = job;
    break;
  }
  if (existing) {
    if (existing.enabled !== on) await jobs.setEnabled(profile, existing.id, on);
    return;
  }
  if (!on) return;
  await jobs.create(profile, {
    name,
    prompt: REVIEW_PROMPT,
    schedule: REVIEW_SCHEDULE,
    deliver: `bot-chat:${profile}`,
  });
}

export interface WorkspaceInput {
  workspace: string;
  /** Left out, the saved key for the same address and workspace is used again. */
  key?: string | undefined;
}

export interface ConnectInput {
  url: string;
  company: WorkspaceInput;
  private: WorkspaceInput;
}

/** Checks that a key is a workspace-scoped key for `workspace` and that Honcho accepts it. */
async function checkSpace(url: string, workspace: string, key: string): Promise<void> {
  const problem = keyScopeProblem(key, workspace);
  if (problem)
    throw new MemoryKeyRefused(`Honcho key is not a workspace key for ${workspace}: ${problem}`);
  try {
    await new Honcho({ url, key }, workspace, { timeoutMs: 10_000 }).check();
  } catch (error) {
    if (error instanceof HonchoError && (error.status === 401 || error.status === 403))
      throw new MemoryKeyRefused("Honcho refused the key", { cause: error });
    throw new MemoryNotReachable("Honcho did not answer as a Honcho", { cause: error });
  }
}

/**
 * Connects a Honcho and turns memory on: the shared company workspace and this installation's
 * private workspace, each called with its own workspace-scoped key. Both workspaces are checked
 * before anything is saved; keys from the same address and workspace are reused when left out.
 * Gives every Bot the provider and makes the memory Bot through `makeKeeper` when there is none.
 */
export function connectMemory(
  context: CompanySource,
  person: string,
  input: ConnectInput,
  makeKeeper: MakeKeeper,
): Promise<{ failed: string[] }> {
  return changeMemory(context, () => configureMemory(context, person, input, makeKeeper));
}

async function configureMemory(
  context: CompanySource,
  person: string,
  input: ConnectInput,
  makeKeeper: MakeKeeper,
) {
  const url = input.url.trim().replace(/\/+$/, "");
  const previous = await readMemoryRow(context.db);
  const previousSpaces = await readMemorySpaces(context.db);
  const same = previous !== null && previous.url === url;
  const companyWorkspace = input.company.workspace.trim();
  const privateWorkspace = input.private.workspace.trim();
  if (companyWorkspace === privateWorkspace)
    throw new MemorySpaceConflict("The company and private memories need different workspaces");

  const saved = (kind: "company" | "private", workspace: string) => {
    if (!same) return undefined;
    const row = previousSpaces.find((each) => each.kind === kind && each.workspace === workspace);
    return row?.key;
  };
  const companyKey = input.company.key?.trim() || saved("company", companyWorkspace);
  const privateKey = input.private.key?.trim() || saved("private", privateWorkspace);
  if (!companyKey || !privateKey)
    throw new MemoryKeyRefused("A workspace key is needed for each memory workspace");
  if (same) {
    for (const linked of previousSpaces.filter((each) => each.kind === "linked"))
      if (linked.workspace === companyWorkspace || linked.workspace === privateWorkspace)
        throw new MemorySpaceConflict(`Workspace ${linked.workspace} is already linked`);
  }
  await Promise.all([
    checkSpace(url, companyWorkspace, companyKey),
    checkSpace(url, privateWorkspace, privateKey),
  ]);

  const hub = await context.hermes();
  const bots = await freshBots(hub);
  const savedKeeper = bots.find((bot) => bot.id === previous?.memoryBot);
  const pending = previous?.keeperProfile;
  if (pending && previous?.memoryBot && savedKeeper?.profileName !== pending)
    throw new BindingError("changed");
  const keeperProfile =
    pending ??
    (savedKeeper
      ? null
      : bots.some((bot) => bot.profileName === MEMORY_BOT)
        ? `${MEMORY_BOT}-${randomBytes(6).toString("hex")}`
        : MEMORY_BOT);
  const values = {
    enabled: !keeperProfile && previous?.enabled === true,
    url,
    recallTokens: previous?.recallTokens ?? DEFAULT_RECALL_TOKENS,
    memoryBot: savedKeeper?.id ?? null,
    keeperProfile,
    connectedBy: person,
    connectedAt: new Date(),
  };
  await context.db.transaction(async (tx) => {
    await tx
      .insert(memoryService)
      .values({ id: MEMORY_ROW, ...values })
      .onConflictDoUpdate({ target: memoryService.id, set: values });
    if (!same) await tx.delete(memorySpace).where(eq(memorySpace.serviceId, MEMORY_ROW));
    const now = new Date();
    const save = async (
      id: string,
      kind: "company" | "private",
      workspace: string,
      key: string,
    ) => {
      await tx
        .insert(memorySpace)
        .values({ id, serviceId: MEMORY_ROW, kind, workspace, key, addedBy: person, addedAt: now })
        .onConflictDoUpdate({
          target: memorySpace.id,
          set: { workspace, key, addedBy: person, addedAt: now },
        });
    };
    await save(COMPANY_SPACE, "company", companyWorkspace, companyKey);
    await save(PRIVATE_SPACE, "private", privateWorkspace, privateKey);
  });

  let keeper = values.memoryBot;
  if (keeperProfile) {
    // Provision verifies its receipt before reporting the ID, even after losing the first response.
    const made = await makeKeeper(keeperProfile, {
      resumeId: keeper ?? undefined,
      created: async (id) => {
        if (profileName(hub, id) !== keeperProfile || keeper) throw new BindingError("changed");
        await context.db
          .update(memoryService)
          .set({ memoryBot: id })
          .where(eq(memoryService.id, MEMORY_ROW));
        keeper = id;
      },
    });
    if (made !== keeper || profileName(hub, made) !== keeperProfile)
      throw new BindingError("changed");
    await context.db
      .update(memoryService)
      .set({ keeperProfile: null })
      .where(eq(memoryService.id, MEMORY_ROW));
  }
  if (!keeper) throw new BindingError("changed");
  await writeMemoryFile(hub, keeper);
  await context.db
    .update(memoryService)
    .set({ enabled: true })
    .where(eq(memoryService.id, MEMORY_ROW));
  return setProviders(context, true, keeper);
}

/**
 * Connects a Honcho Novogent runs itself: makes the company and private workspaces with the
 * installer's admin key, mints one workspace-scoped key for each, then connects with those keys.
 * The admin key is not stored. A key this Honcho's own secret did not sign is refused, so another
 * program that answers on its port cannot become the company's memory.
 */
export async function connectLocalMemory(
  context: CompanySource,
  person: string,
  { url, adminKey, secret }: { url: string; adminKey: string; secret: string },
  makeKeeper: MakeKeeper,
): Promise<{ failed: string[] }> {
  const base = url.trim().replace(/\/+$/, "");
  const suffix = randomBytes(6).toString("hex");
  const companyWorkspace = `novogent-${suffix}-company`;
  const privateWorkspace = `novogent-${suffix}-private`;
  const admin = { url: base, key: adminKey };
  try {
    await new Honcho(admin, companyWorkspace, { timeoutMs: 10_000 }).ensureWorkspace();
    await new Honcho(admin, privateWorkspace, { timeoutMs: 10_000 }).ensureWorkspace();
    const [companyKey, privateKey] = await Promise.all([
      createWorkspaceKey(admin, companyWorkspace),
      createWorkspaceKey(admin, privateWorkspace),
    ]);
    if (!signedWith(companyKey, secret) || !signedWith(privateKey, secret))
      throw new MemoryKeyRefused("This installation's Honcho did not sign the keys");
    return await connectMemory(
      context,
      person,
      {
        url: base,
        company: { workspace: companyWorkspace, key: companyKey },
        private: { workspace: privateWorkspace, key: privateKey },
      },
      makeKeeper,
    );
  } catch (error) {
    if (error instanceof MemoryKeyRefused || error instanceof MemoryNotReachable) throw error;
    if (error instanceof HonchoError && (error.status === 401 || error.status === 403))
      throw new MemoryKeyRefused("Honcho refused the admin key", { cause: error });
    if (error instanceof HonchoError || error instanceof HonchoUnreachable)
      throw new MemoryNotReachable("Honcho did not answer as a Honcho", { cause: error });
    throw error;
  }
}

/**
 * Turns memory off: every Bot goes back to Hermes's built-in memory and the memory Bot's review
 * stops. Honcho keeps everything, and the rows keep the workspaces for the next time it is on.
 */
export function disconnectMemory(context: CompanySource): Promise<{ failed: string[] }> {
  return changeMemory(context, async () => {
    const row = await readMemoryRow(context.db);
    if (!row) return { failed: [] };
    if (row.enabled)
      await context.db
        .update(memoryService)
        .set({ enabled: false })
        .where(eq(memoryService.id, MEMORY_ROW));
    // A previous attempt may have missed an offline machine. The same operation repairs it.
    return setProviders(context, false, row.keeperProfile ? null : row.memoryBot);
  });
}
