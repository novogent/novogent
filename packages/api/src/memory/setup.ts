import { randomBytes } from "node:crypto";

import type { Database } from "@novogent/db";
import { memoryService, memorySpace } from "@novogent/db/schema/memory";
import { novogentPlugin, routines, type HermesHub } from "@novogent/hermes";
import {
  DEFAULT_RECALL_TOKENS,
  Honcho,
  HonchoError,
  HonchoUnreachable,
  createWorkspaceKey,
  keyScopeProblem,
} from "@novogent/memory";
import { eq } from "drizzle-orm";

import { freshBots } from "../bot-record";
import { profileName } from "../company/identity";
import type { Context } from "../context";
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

/**
 * The memory Bot's instructions: who it is, and room for what the company adds on its Bot page. Its
 * steps come from the server at each session's start (`KEEPER_STEPS`), so they follow the version.
 * Bot-facing text, so English (AGENTS.md "No literal UI text").
 */
export const KEEPER_SOUL = `You are the company's memory keeper. You do not do the company's work: you keep what the company and its Bots remember correct, current and short, so every Bot recalls the right facts at the right moment.

Novogent gives you the memory keys, your review steps and your rules at the start of every conversation, as the installed version has them. What the company writes here adds to them.`;

const REVIEW_PROMPT =
  "Run your memory review now: go through the conversations since your last review and keep the company's memory correct, current and short, as your instructions describe.";

export class MemoryNotReachable extends Error {
  override name = "MemoryNotReachable";
}

export class MemoryKeyRefused extends Error {
  override name = "MemoryKeyRefused";
}

export class MemorySpaceConflict extends Error {
  override name = "MemorySpaceConflict";
}

/** Only Hermes receives profile names. Report each failed change under its company ID. */
async function setProviders(hub: HermesHub, on: boolean): Promise<string[]> {
  const bots = await freshBots(hub);
  const failed: string[] = [];
  let next = 0;
  const worker = async () => {
    while (next < bots.length) {
      const bot = bots[next++]!;
      await novogentPlugin
        .setMemoryProvider(hub, profileName(hub, bot.id), on)
        .catch(() => failed.push(bot.id));
    }
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, bots.length) }, worker));
  return failed;
}

/** Gives a new Bot Novogent's memory provider while memory is on; a failure leaves it on built-in memory. */
export async function joinMemory(
  db: Pick<Database, "select">,
  hub: HermesHub,
  id: string,
): Promise<void> {
  const row = await readMemoryRow(db);
  if (row?.enabled)
    await novogentPlugin.setMemoryProvider(hub, profileName(hub, id), true).catch(() => undefined);
}

/** The memory Bot's daily review, made once; a review that already exists is kept as it is. */
async function ensureReview(hub: HermesHub, botId: string, on: boolean): Promise<void> {
  const profile = profileName(hub, botId);
  const jobs = new routines.HermesRoutines(hub.api);
  const name = routines.taggedName(profile, REVIEW_NAME);
  const existing = (await jobs.list(profile)).find((job) => job.name === name);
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
export async function connectMemory(
  context: Pick<Context, "db" | "hermes">,
  person: string,
  input: ConnectInput,
  makeKeeper: (profile: string) => Promise<string>,
): Promise<{ failed: string[] }> {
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

  const values = {
    enabled: true,
    url,
    recallTokens: previous?.recallTokens ?? DEFAULT_RECALL_TOKENS,
    memoryBot: previous?.memoryBot ?? null,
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

  const hub = await context.hermes();
  const bots = await freshBots(hub);
  // Neither the old profile name nor a copy of the keeper's instructions grants review access.
  let keeper = bots.find((bot) => bot.id === values.memoryBot)?.id;
  if (!keeper) {
    const name = bots.some((bot) => bot.profileName === MEMORY_BOT)
      ? `${MEMORY_BOT}-${randomBytes(2).toString("hex")}`
      : MEMORY_BOT;
    keeper = await makeKeeper(name);
    if (profileName(hub, keeper) !== name || bots.some((bot) => bot.id === keeper))
      throw new Error("The new memory Bot has no matching binding");
    await context.db
      .update(memoryService)
      .set({ memoryBot: keeper })
      .where(eq(memoryService.id, MEMORY_ROW));
  }
  await writeMemoryFile(hub, keeper);
  const failed = await setProviders(hub, true);
  await ensureReview(hub, keeper, true).catch(() => failed.push(keeper));
  return { failed };
}

/**
 * Connects a Honcho Novogent runs itself: makes the company and private workspaces with the
 * installer's admin key, mints one workspace-scoped key for each, then connects with those keys.
 * The admin key is not stored.
 */
export async function connectLocalMemory(
  context: Pick<Context, "db" | "hermes">,
  person: string,
  url: string,
  adminKey: string,
  makeKeeper: (profile: string) => Promise<string>,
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
export async function disconnectMemory(
  context: Pick<Context, "db" | "hermes">,
): Promise<{ failed: string[] }> {
  const row = await readMemoryRow(context.db);
  if (!row?.enabled) return { failed: [] };
  await context.db
    .update(memoryService)
    .set({ enabled: false })
    .where(eq(memoryService.id, MEMORY_ROW));
  const hub = await context.hermes();
  const failed = await setProviders(hub, false);
  const keeper = row.memoryBot;
  if (keeper) await ensureReview(hub, keeper, false).catch(() => failed.push(keeper));
  return { failed };
}
