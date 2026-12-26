import { randomUUID } from "node:crypto";

import type { Database } from "@novogent/db";
import { botAction } from "@novogent/db/schema/actions";
import { and, desc, eq, gte, inArray, isNotNull, lt, ne, or } from "drizzle-orm";
import { z } from "zod";

import {
  ACTION_REASON_MAX,
  ACTION_SUMMARY_MAX,
  actionOutcomeSchema,
  BOT_ACTION_DAYS,
  type BotAction,
  type Obstacles,
} from "../schemas/actions";
import type { HistoryItem } from "../schemas/chat";
import { repeatDesk } from "./repeats";
import { chargeCalls } from "./tool-charges";

// A Bot's actions (ADR-024): each tool call Hermes ran, sent in batches by the plugin's
// `post_tool_call` hook (hermes-plugin/actions.py) and kept for BOT_ACTION_DAYS.

const DAY_MS = 24 * 60 * 60 * 1000;
/** The plugin sends at most this many actions in one call. */
const BATCH_MAX = 100;
/** The same limit as READ_MAX in hermes-plugin/actions.py. */
const READ_TEXT_MAX = 20_000;
/** Old actions are deleted at most this often, by the batch that arrives next. */
const PRUNE_EVERY_MS = 60 * 60 * 1000;

/** What the plugin's hook sends for one tool call. */
export const actionArgs = z.object({
  actions: z
    .array(
      z.object({
        tool: z.string().min(1).max(128),
        outcome: actionOutcomeSchema,
        summary: z.string().max(ACTION_SUMMARY_MAX),
        reason: z.string().max(ACTION_REASON_MAX).nullable().default(null),
        duration_ms: z
          .number()
          .int()
          .min(0)
          .max(24 * 60 * 60 * 1000),
        /** Milliseconds since the epoch, when the tool ran. */
        at: z.number().int().positive(),
        /** The Hermes session it ran in, and whether a routine or a card started that turn. */
        session: z.string().min(1).max(256).nullable().default(null),
        /** The id Hermes's stored chat gives the step. */
        call: z.string().min(1).max(256).nullable().default(null),
        unattended: z.boolean().default(false),
        /** The board card the turn works on, by its id on the Bot's own board. */
        card: z.string().min(1).max(256).nullish(),
        /**
         * Hermes refused the call because the turn had made it `tries` times already; `run` is the
         * routine or card the turn works on.
         */
        repeat: z
          .object({
            tries: z.number().int().min(1).max(10_000),
            turn: z.string().min(1).max(256),
            run: z
              .object({ kind: z.enum(["routine", "card"]), id: z.string().min(1).max(256) })
              .nullable(),
          })
          .nullable()
          .default(null),
      }),
    )
    .max(BATCH_MAX)
    .default([]),
  /** Each step a card's run began, so that one that takes long is known while it runs. */
  steps: z
    .array(
      z.object({
        card: z.string().min(1).max(256),
        tool: z.string().min(1).max(128),
        call: z.string().min(1).max(256).nullable(),
        at: z.number().int().positive(),
      }),
    )
    .max(BATCH_MAX)
    .default([]),
  /** What Hermes handed a card's run while it worked: the comments written meanwhile. */
  read: z
    .array(z.object({ card: z.string().min(1).max(256), text: z.string().max(READ_TEXT_MAX) }))
    .max(BATCH_MAX)
    .default([]),
});
export type ActionArgs = z.infer<typeof actionArgs>;

const keptSince = (now: number) => new Date(now - BOT_ACTION_DAYS * DAY_MS);

const prunedAt = new WeakMap<Database, number>();

/**
 * Keeps one batch of a Bot's actions, and every hour deletes those older than the retention. A
 * time in the future, from a clock that runs ahead of the server's, is kept as now. `cards` holds
 * the company's id of each card by the one the Bot's own board knows it by.
 */
export async function recordActions(
  db: Database,
  botId: string,
  args: Pick<ActionArgs, "actions">,
  now = Date.now(),
  cards: ReadonlyMap<string, string> = new Map(),
): Promise<void> {
  if (args.actions.length === 0) return;
  const repeated = await repeatDesk(db).note(botId, args.actions);
  await chargeCalls(db, botId, args.actions, now);
  await db.insert(botAction).values(
    args.actions.map((action, index) => ({
      id: randomUUID(),
      botId,
      tool: action.tool,
      outcome: action.outcome,
      summary: action.summary,
      reason: action.outcome === "ok" ? null : action.reason || null,
      durationMs: action.duration_ms,
      session: action.session,
      call: action.call,
      unattended: action.unattended,
      card: (action.card && cards.get(action.card)) || null,
      repeated: repeated[index] ?? null,
      at: new Date(Math.min(action.at, now)),
    })),
  );
  if (now - (prunedAt.get(db) ?? 0) < PRUNE_EVERY_MS) return;
  prunedAt.set(db, now);
  await db.delete(botAction).where(lt(botAction.at, keptSince(now)));
}

/**
 * Marks a chat's stored steps that failed or were refused. Hermes's history names a step's call but
 * leaves its result out, so without the record a refused task would read as one that was opened. A
 * step older than BOT_ACTION_DAYS has no record and reads as done. The first refused repeat of a
 * turn says how often the call was made.
 */
export async function markFailedSteps(
  db: Database,
  botId: string,
  items: readonly HistoryItem[],
): Promise<HistoryItem[]> {
  const calls = items.flatMap((item) => (item.kind === "step" && item.ok ? [item.id] : []));
  if (calls.length === 0) return [...items];
  const rows = await db
    .select({ call: botAction.call, repeated: botAction.repeated })
    .from(botAction)
    .where(
      and(eq(botAction.botId, botId), ne(botAction.outcome, "ok"), inArray(botAction.call, calls)),
    );
  const failed = new Map(rows.map(({ call, repeated }) => [call, repeated]));
  return items.map((item) => {
    if (item.kind !== "step" || !failed.has(item.id)) return item;
    const repeated = failed.get(item.id);
    return { ...item, ok: false, ...(repeated ? { repeated } : {}) };
  });
}

const OBSTACLES_MAX = 40;

type ActionRow = typeof botAction.$inferSelect;
/** Finds the runs of `rows` nobody was at whose words are another person's. */
type OthersAmong = (rows: readonly ActionRow[]) => Promise<(row: ActionRow) => boolean>;

/**
 * What stopped `bots` lately: each refused call, and each failed one that says why, counted once per
 * reason. A command that only ended with an error code is ordinary work and carries no reason.
 * `readable` picks the sessions of a Bot whose reasons may be shown, as `listActions` does.
 */
export async function listObstacles(
  db: Database,
  { bots, days }: { bots: readonly string[]; days: number },
  readable: (botId: string, sessions: ReadonlySet<string>) => Promise<ReadonlySet<string>>,
  othersAmong: OthersAmong,
  now = Date.now(),
): Promise<Obstacles> {
  const rows = await db
    .select()
    .from(botAction)
    .where(
      and(
        inArray(botAction.botId, [...bots]),
        gte(botAction.at, new Date(now - days * DAY_MS)),
        or(eq(botAction.outcome, "blocked"), isNotNull(botAction.reason)),
      ),
    )
    .orderBy(desc(botAction.at), desc(botAction.id));
  const sessions = new Map<string, Set<string>>();
  for (const { botId, session, unattended } of rows)
    if (session && !unattended)
      sessions.set(botId, (sessions.get(botId) ?? new Set()).add(session));
  const open = new Map<string, ReadonlySet<string>>();
  for (const [botId, own] of sessions) open.set(botId, await readable(botId, own));
  const ofOthers = await othersAmong(rows.filter(({ unattended }) => unattended));
  const found = new Map<string, Obstacles["obstacles"][number]>();
  for (const row of rows) {
    if (row.outcome === "ok") continue;
    const shown = row.unattended
      ? !ofOthers(row)
      : row.session && open.get(row.botId)?.has(row.session);
    const action =
      row.tool === "run_novogent_action"
        ? (/^action: ([\w.]+)/.exec(row.summary)?.[1] ?? null)
        : null;
    const reason = shown ? row.reason : null;
    const key = JSON.stringify([row.botId, row.tool, action, row.outcome, reason]);
    const same = found.get(key);
    if (same) same.times += 1;
    else
      found.set(key, {
        botId: row.botId,
        tool: row.tool,
        action,
        outcome: row.outcome,
        reason,
        times: 1,
        last: row.at,
      });
  }
  const all = [...found.values()].sort((a, b) => b.times - a.times);
  return { obstacles: all.slice(0, OBSTACLES_MAX), more: Math.max(0, all.length - OBSTACLES_MAX) };
}

/** The tools a Bot reaches a teammate with: Novogent's own, and Hermes's in a Bot Chat. */
export const TEAMMATE_TOOLS = ["ask_teammate", "message_agent"];

/** The calls in which `bots` reached a teammate within the retention, newest first, a page at a time. */
export async function teammateCalls(
  db: Database,
  { bots, cursor, limit }: { bots: readonly string[]; cursor?: string | undefined; limit: number },
  now = Date.now(),
): Promise<{ rows: (typeof botAction.$inferSelect)[]; next: string | null }> {
  const rows = await db
    .select()
    .from(botAction)
    .where(
      and(
        inArray(botAction.tool, TEAMMATE_TOOLS),
        inArray(botAction.botId, [...bots]),
        gte(botAction.at, keptSince(now)),
        before(cursor),
      ),
    )
    .orderBy(desc(botAction.at), desc(botAction.id))
    .limit(limit + 1);
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  return { rows: page, next: rows.length > limit && last ? cursorOf(last) : null };
}

/** A page's cursor: the last action's time and id, since several can share a millisecond. */
const cursorOf = (action: { at: Date; id: string }) => `${action.at.getTime()}:${action.id}`;

function parseCursor(cursor: string | undefined): { at: Date; id: string } | null {
  const match = cursor ? /^(\d+):(.+)$/.exec(cursor) : null;
  return match ? { at: new Date(Number(match[1])), id: match[2] as string } : null;
}

function before(cursor: string | undefined) {
  const after = parseCursor(cursor);
  return after
    ? or(lt(botAction.at, after.at), and(eq(botAction.at, after.at), lt(botAction.id, after.id)))
    : undefined;
}

/**
 * A Bot's actions within the retention, newest first, one page at a time. A summary repeats a few
 * words of what a conversation is about, so `readable` picks the sessions it may be shown from; a
 * routine's and a card's are the Bot's own work, but for another person's look.
 */
export async function listActions(
  db: Database,
  input: { botId: string; cursor?: string; limit: number },
  readable: (sessions: ReadonlySet<string>) => Promise<ReadonlySet<string>>,
  othersAmong: OthersAmong,
  now = Date.now(),
): Promise<{ actions: BotAction[]; next: string | null }> {
  const rows = await db
    .select()
    .from(botAction)
    .where(
      and(
        eq(botAction.botId, input.botId),
        gte(botAction.at, keptSince(now)),
        before(input.cursor),
      ),
    )
    .orderBy(desc(botAction.at), desc(botAction.id))
    .limit(input.limit + 1);
  const page = rows.slice(0, input.limit);
  const last = page.at(-1);
  const open = await readable(
    new Set(page.flatMap(({ session, unattended }) => (session && !unattended ? [session] : []))),
  );
  const ofOthers = await othersAmong(page.filter(({ unattended }) => unattended));
  const shown = (row: ActionRow) =>
    row.unattended ? !ofOthers(row) : row.session !== null && open.has(row.session);
  return {
    actions: page.map((row) => ({
      id: row.id,
      tool: row.tool,
      outcome: row.outcome,
      summary: shown(row) ? row.summary : null,
      durationMs: row.durationMs,
      at: row.at,
    })),
    next: rows.length > input.limit && last ? cursorOf(last) : null,
  };
}
