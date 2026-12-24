import type { Database } from "@novogent/db";
import { decision } from "@novogent/db/schema/company";
import { ORPCError } from "@orpc/server";
import { and, desc, eq, notExists } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";

import { accessFor, accessOf, type Access } from "../access/access";
import { worksWith } from "../access/filters";
import type { BotCaller, Context } from "../context";
import { FROM_NOW_ON, lastingOf, lastsUntil, type DecisionAmount } from "../schemas/company";
import { ToolRefusal } from "./desk";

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

/** The Bot's permissions of one kind that nobody took back and that have not run out, the newest first. */
export async function standingRows(
  db: Reader,
  botId: string,
  kind: "escalation" | "draft",
): Promise<Row[]> {
  const rows = await db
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
  const now = Date.now();
  return rows.filter((row) => (lastsUntil(row, row.settledAt?.getTime() ?? 0) ?? Infinity) > now);
}

/** Whether whoever gave a permission over what the Bot decides or sends still manages it. */
async function giverStands(db: Database, row: Row): Promise<boolean> {
  if (!row.settledBy || !row.botId) return false;
  const access = await accessFor({ db }, row.settledBy);
  return worksWith(access, row.botId) && access.may(row.botId, "manage");
}

/**
 * The kinds of decision the Bot may make itself in this turn, which `access` stands for. One given
 * in a person's own conversation counts in their turns alone, since its words come from there.
 */
export async function lastingPermissions(db: Database, botId: string, access: Access) {
  const found = [];
  for (const row of await standingRows(db, botId, "escalation")) {
    const lasting = lastingOf(row);
    if (!lasting || (row.forUser !== null && row.forUser !== access.person?.id)) continue;
    if (!(await giverStands(db, row))) continue;
    found.push({
      id: row.id,
      covers: lasting.covers,
      each: lasting.each,
      actions: lasting.actions,
      until: new Date(lastsUntil(row, row.settledAt?.getTime() ?? 0) ?? 0).toISOString(),
    });
  }
  return found;
}

/** Refuses a decision the Bot records under a permission that does not hold for it. */
export async function requirePermission(
  source: Pick<Context, "db">,
  caller: BotCaller,
  under: string,
  amount: DecisionAmount | undefined,
): Promise<void> {
  const access = await standingAccess(source, caller);
  const given = access
    ? (await lastingPermissions(source.db, caller.profile, access)).find(({ id }) => id === under)
    : undefined;
  if (!given)
    throw new ToolRefusal(
      "No permission with that id holds in this turn: it ran out, was taken back, or nobody it was given for stands behind the turn. Escalate the decision.",
    );
  if (!amount || amount.value === 0) return;
  if (!given.each) throw new ToolRefusal("That permission covers no spending. Escalate it.");
  if (amount.currency !== given.each.currency || amount.value > given.each.value)
    throw new ToolRefusal(
      `That permission covers up to ${given.each.value} ${given.each.currency} each time. Escalate this one.`,
    );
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
    if (!waysOf(row).some((way) => ways.includes(way)) || !(await giverStands(db, row))) continue;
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
