import { randomUUID } from "node:crypto";

import type { Database } from "@novogent/db";
import { botAction } from "@novogent/db/schema/actions";
import { and, desc, eq, gte, lt, or } from "drizzle-orm";
import { z } from "zod";

import {
  ACTION_SUMMARY_MAX,
  actionOutcomeSchema,
  BOT_ACTION_DAYS,
  type BotAction,
} from "../schemas/actions";

// A Bot's actions (ADR-024): each tool call Hermes ran, sent in batches by the plugin's
// `post_tool_call` hook (hermes-plugin/actions.py) and kept for BOT_ACTION_DAYS.

const DAY_MS = 24 * 60 * 60 * 1000;
/** The plugin sends at most this many actions in one call. */
const BATCH_MAX = 100;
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
        duration_ms: z
          .number()
          .int()
          .min(0)
          .max(24 * 60 * 60 * 1000),
        /** Milliseconds since the epoch, when the tool ran. */
        at: z.number().int().positive(),
        /** The Hermes session it ran in, and whether a routine or a card started that turn. */
        session: z.string().min(1).max(256).nullable().default(null),
        unattended: z.boolean().default(false),
      }),
    )
    .min(1)
    .max(BATCH_MAX),
});
export type ActionArgs = z.infer<typeof actionArgs>;

const keptSince = (now: number) => new Date(now - BOT_ACTION_DAYS * DAY_MS);

const prunedAt = new WeakMap<Database, number>();

/**
 * Keeps one batch of a Bot's actions, and every hour deletes those older than the retention. A
 * time in the future, from a clock that runs ahead of the server's, is kept as now.
 */
export async function recordActions(
  db: Database,
  botId: string,
  args: ActionArgs,
  now = Date.now(),
): Promise<void> {
  await db.insert(botAction).values(
    args.actions.map((action) => ({
      id: randomUUID(),
      botId,
      tool: action.tool,
      outcome: action.outcome,
      summary: action.summary,
      durationMs: action.duration_ms,
      session: action.session,
      unattended: action.unattended,
      at: new Date(Math.min(action.at, now)),
    })),
  );
  if (now - (prunedAt.get(db) ?? 0) < PRUNE_EVERY_MS) return;
  prunedAt.set(db, now);
  await db.delete(botAction).where(lt(botAction.at, keptSince(now)));
}

/** A page's cursor: the last action's time and id, since several can share a millisecond. */
const cursorOf = (action: { at: Date; id: string }) => `${action.at.getTime()}:${action.id}`;

function parseCursor(cursor: string | undefined): { at: Date; id: string } | null {
  const match = cursor ? /^(\d+):(.+)$/.exec(cursor) : null;
  return match ? { at: new Date(Number(match[1])), id: match[2] as string } : null;
}

/**
 * A Bot's actions within the retention, newest first, one page at a time. A summary repeats a few
 * words of what a conversation is about, so `readable` picks the sessions it may be shown from; a
 * routine's and a card's are the Bot's own work.
 */
export async function listActions(
  db: Database,
  input: { botId: string; cursor?: string; limit: number },
  readable: (sessions: ReadonlySet<string>) => Promise<ReadonlySet<string>>,
  now = Date.now(),
): Promise<{ actions: BotAction[]; next: string | null }> {
  const after = parseCursor(input.cursor);
  const rows = await db
    .select()
    .from(botAction)
    .where(
      and(
        eq(botAction.botId, input.botId),
        gte(botAction.at, keptSince(now)),
        after
          ? or(
              lt(botAction.at, after.at),
              and(eq(botAction.at, after.at), lt(botAction.id, after.id)),
            )
          : undefined,
      ),
    )
    .orderBy(desc(botAction.at), desc(botAction.id))
    .limit(input.limit + 1);
  const page = rows.slice(0, input.limit);
  const last = page.at(-1);
  const open = await readable(
    new Set(page.flatMap(({ session, unattended }) => (session && !unattended ? [session] : []))),
  );
  return {
    actions: page.map((row) => ({
      id: row.id,
      tool: row.tool,
      outcome: row.outcome,
      summary:
        row.unattended || (row.session !== null && open.has(row.session)) ? row.summary : null,
      durationMs: row.durationMs,
      at: row.at,
    })),
    next: rows.length > input.limit && last ? cursorOf(last) : null,
  };
}
