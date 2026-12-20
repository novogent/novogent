// Hermes's learning loop: the background review it runs after a turn, and the approval gate for
// memory and skill writes (`tools/write_approval.py`). A gated write waits in the profile's
// `pending/{memory,skills}/<id>.json`; Hermes's own `/memory` and `/skills` commands answer it.

import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

import { z } from "zod";

import type { HermesApi } from "./api";
import type { BotConnection } from "./connection";
import { profileFolder, type HermesInstall } from "./install";
import { assertProfileName } from "./profile-name";

export type LearningKind = "memory" | "skills";

export interface LearningSettings {
  /** Whether Hermes reviews a finished turn in the background (`auxiliary.background_review.enabled`). */
  review: boolean;
  /** Whether a memory write waits for a person (`memory.write_approval`). */
  askMemory: boolean;
  /** Whether a skill write waits for a person (`skills.write_approval`). */
  askSkills: boolean;
}

/** One write waiting for a person's answer. */
export interface PendingWrite {
  id: string;
  kind: LearningKind;
  /** Hermes's verb: add, replace or remove for memory; create, patch, edit, delete... for skills. */
  action: string;
  /** Hermes's one-line gist of the write. */
  summary: string;
  /** The new text a memory write saves, when it has one. */
  text: string | null;
  /** Made by the background review rather than in a conversation. */
  background: boolean;
  /** Milliseconds since the epoch. */
  at: number;
}

const truthy = (value: unknown, unset: boolean) =>
  value === undefined || value === null
    ? unset
    : value === true || (typeof value === "string" && /^(true|1|yes|on|enabled)$/i.test(value));

const settingsSchema = z.object({
  memory: z.object({ write_approval: z.unknown() }).partial().nullish(),
  skills: z.object({ write_approval: z.unknown() }).partial().nullish(),
  auxiliary: z
    .object({ background_review: z.object({ enabled: z.unknown() }).partial().nullish() })
    .partial()
    .nullish(),
});

export async function learningSettings(api: HermesApi, profile: string): Promise<LearningSettings> {
  const config = await api.request("GET", "/api/config", { profile, schema: settingsSchema });
  return {
    review: truthy(config.auxiliary?.background_review?.enabled, true),
    askMemory: truthy(config.memory?.write_approval, false),
    askSkills: truthy(config.skills?.write_approval, false),
  };
}

/** Changes the given switches only; Hermes deep-merges the body into the profile's config. */
export async function setLearningSettings(
  api: HermesApi,
  profile: string,
  change: Partial<LearningSettings>,
): Promise<void> {
  const config: Record<string, unknown> = {};
  if (change.review !== undefined)
    config.auxiliary = { background_review: { enabled: change.review } };
  if (change.askMemory !== undefined) config.memory = { write_approval: change.askMemory };
  if (change.askSkills !== undefined) config.skills = { write_approval: change.askSkills };
  if (Object.keys(config).length === 0) return;
  await api.request("PUT", "/api/config", {
    profile,
    body: { config },
    schema: z.object({ ok: z.literal(true) }),
  });
}

const PENDING_ID = /^[0-9a-f]{8}$/;
const MAX_TEXT = 4000;

const pendingSchema = z.object({
  id: z.string().regex(PENDING_ID),
  action: z.string().catch(""),
  summary: z.string().catch(""),
  origin: z.string().catch("foreground"),
  created_at: z.number().catch(0),
  payload: z.record(z.string(), z.unknown()).catch({}),
});

const operationSchema = z.object({ content: z.string().optional() });

/** The new text of a memory write: one operation's `content`, or a batch's joined. */
function memoryText(payload: Record<string, unknown>): string | null {
  const operations = z.array(operationSchema).safeParse(payload.operations);
  const texts = operations.success
    ? operations.data.map((operation) => operation.content ?? "")
    : [typeof payload.content === "string" ? payload.content : ""];
  const text = texts.filter(Boolean).join("\n");
  return text ? text.slice(0, MAX_TEXT) : null;
}

const pendingFolder = (install: Pick<HermesInstall, "home">, profile: string, kind: LearningKind) =>
  join(profileFolder(install, profile), "pending", kind);

async function readKind(
  install: Pick<HermesInstall, "home">,
  profile: string,
  kind: LearningKind,
): Promise<PendingWrite[]> {
  const folder = pendingFolder(install, profile, kind);
  const names = await readdir(folder).catch(() => [] as string[]);
  const writes = await Promise.all(
    names
      .filter((name) => name.endsWith(".json"))
      .map(async (name) => {
        const raw = await readFile(join(folder, name), "utf8").catch(() => null);
        if (raw === null) return null;
        let json: unknown;
        try {
          json = JSON.parse(raw.replace(/^﻿/, ""));
        } catch {
          return null;
        }
        const record = pendingSchema.safeParse(json);
        // Hermes reads a pending write only from `<id>.json` and acts on it by that id.
        if (!record.success || name !== `${record.data.id}.json`) return null;
        return {
          id: record.data.id,
          kind,
          action: record.data.action,
          summary: record.data.summary,
          text: kind === "memory" ? memoryText(record.data.payload) : null,
          background: record.data.origin === "background_review",
          at: record.data.created_at * 1000,
        } satisfies PendingWrite;
      }),
  );
  return writes.filter((write) => write !== null);
}

/** The writes waiting for a person, oldest first. */
export async function pendingWrites(
  install: Pick<HermesInstall, "home">,
  profile: string,
): Promise<PendingWrite[]> {
  assertProfileName(profile);
  const [memory, skills] = await Promise.all([
    readKind(install, profile, "memory"),
    readKind(install, profile, "skills"),
  ]);
  return [...memory, ...skills].sort((a, b) => a.at - b.at);
}

/** Hermes kept the write waiting: an entry it changes moved on since, so only Skip is left. */
export class PendingWriteRefused extends Error {
  override name = "PendingWriteRefused";
}

/** The Bot is in the middle of a turn, when Hermes takes no such command; the write still waits. */
export class PendingWriteBusy extends Error {
  override name = "PendingWriteBusy";
}

// A reply's last words are on the screen a moment before its turn ends.
const BUSY_TRIES = 10;
const BUSY_WAIT_MS = 500;

/**
 * Applies or drops one waiting write through Hermes's own `/memory` or `/skills` command, which
 * checks the write against the entry it targets. A write still waiting afterwards was refused, or
 * Hermes put the command off because a turn runs; it says which only in words of its own language.
 */
export async function answerPendingWrite(
  install: Pick<HermesInstall, "home">,
  bot: Pick<BotConnection, "profile" | "dispatchCommand"> & {
    queueState: () => Promise<{ running: boolean }>;
  },
  kind: LearningKind,
  id: string,
  apply: boolean,
  waitMs = BUSY_WAIT_MS,
): Promise<void> {
  if (!PENDING_ID.test(id)) throw new PendingWriteRefused("No such write.");
  let triedIdle = false;
  for (let attempt = 1; ; attempt += 1) {
    const result = await bot.dispatchCommand(kind, `${apply ? "approve" : "reject"} ${id}`);
    const still = (await readKind(install, bot.profile, kind)).some((write) => write.id === id);
    if (!still) return;
    const { running } = await bot.queueState();
    // The turn may have ended between the two questions, so only a second refusal counts.
    if (!running && triedIdle)
      throw new PendingWriteRefused(
        result.output || result.message || result.notice || "Hermes kept the write waiting.",
      );
    if (attempt >= BUSY_TRIES) throw new PendingWriteBusy(`${bot.profile} is in a turn`);
    triedIdle = !running;
    if (running) await new Promise((resolve) => setTimeout(resolve, waitMs));
  }
}
