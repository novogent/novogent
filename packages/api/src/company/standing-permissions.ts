import type { Database } from "@novogent/db";
import { decision } from "@novogent/db/schema/company";
import { ORPCError } from "@orpc/server";
import { and, desc, eq, notExists } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";

import { accessFor, accessOf, type Access } from "../access/access";
import { worksWith } from "../access/filters";
import type { BotCaller, Context } from "../context";
import { FROM_NOW_ON } from "../schemas/company";

// What a person allowed a Bot from now on (ADR-024). The answer to the first request is the
// permission: a settled decision with the choice `FROM_NOW_ON` that nobody has reversed.

type Row = typeof decision.$inferSelect;
type Reader = Pick<Database, "select">;

const back = alias(decision, "taken_back");

/** Whether no later decision reverses the one the query reads. */
export const notReversed = (db: Reader) =>
  notExists(
    db
      .select({ id: back.id })
      .from(back)
      // A reversal names its decision's Bot, which has an index; `reverses` has none.
      .where(and(eq(back.botId, decision.botId), eq(back.reverses, decision.id))),
  );

/** Whether the decision gave its Bot a permission that lasts until it is reversed. */
export const gaveStanding = (row: Pick<Row, "status" | "choice" | "settledByKind">): boolean =>
  row.status === "settled" && row.choice === FROM_NOW_ON && row.settledByKind === "person";

/** The Bot's permissions of one kind that nobody took back, the newest first. */
export function standingRows(
  db: Reader,
  botId: string,
  kind: "escalation" | "draft",
): Promise<Row[]> {
  return db
    .select()
    .from(decision)
    .where(
      and(
        eq(decision.botId, botId),
        eq(decision.kind, kind),
        eq(decision.status, "settled"),
        eq(decision.choice, FROM_NOW_ON),
        eq(decision.settledByKind, "person"),
        notReversed(db),
      ),
    )
    .orderBy(desc(decision.settledAt), desc(decision.id));
}

/** The ways of sending a draft holds: its tool, or each kind of sending command it matched. */
export const waysOf = (row: Pick<Row, "data">): string[] => {
  const ways = row.data?.ways;
  return Array.isArray(ways) ? ways.filter((way) => typeof way === "string") : [];
};

/**
 * Whether a send went out as it was called, under a permission or a policy that lets sends out, so
 * nobody ever saw it as a draft.
 */
export const sentAtOnce = (row: Pick<Row, "data" | "createdAt" | "settledAt">): boolean =>
  (typeof row.data?.under === "string" || row.data?.open === true) &&
  row.settledAt?.getTime() === row.createdAt.getTime();

/**
 * The permission under which the Bot may send in every one of `ways` without asking, or null. It
 * holds while whoever gave it still manages the Bot and could answer its drafts.
 */
export async function standingSend(
  db: Database,
  botId: string,
  ways: readonly string[],
): Promise<string | null> {
  if (ways.length === 0) return null;
  const rows = await standingRows(db, botId, "draft");
  const under = new Map<string, string>();
  for (const row of rows) {
    if (!row.settledBy || !waysOf(row).some((way) => ways.includes(way))) continue;
    const access = await accessFor({ db }, row.settledBy);
    if (!worksWith(access, botId) || !access.may(botId, "manage")) continue;
    for (const way of waysOf(row)) if (!under.has(way)) under.set(way, row.id);
  }
  return ways.every((way) => under.has(way)) ? (under.get(ways[0] ?? "") ?? null) : null;
}

/**
 * What the turn may do, when it may use what was allowed from now on; null when it may not. A
 * person, a routine or a card has to stand behind it, and nobody else may have written its words, as
 * in a conversation several people read or in work that started outside the company.
 */
export async function standingAccess(
  source: Pick<Context, "db">,
  caller: BotCaller,
): Promise<Access | null> {
  if (caller.work?.shared || caller.work?.outside) return null;
  try {
    const access = await accessOf({ db: source.db, session: null, bot: caller });
    return access?.unasked ? null : access;
  } catch (error) {
    if (error instanceof ORPCError) return null;
    throw error;
  }
}
