import { randomBytes } from "node:crypto";

import type { Database } from "@novogent/db";
import {
  cardCheck,
  cardVerdict,
  type CheckedLine,
  type RestartedCard,
} from "@novogent/db/schema/checks";
import { botBinding } from "@novogent/db/schema/installations";
import { kanban } from "@novogent/hermes";
import { and, asc, eq, isNotNull, isNull } from "drizzle-orm";

import { accessFor } from "../access/access";
import { authorityOf } from "../access/authority";
import { CHECK_ROUNDS, type BoardCard, type CardView } from "../schemas/board";
import { activeBinding } from "./bindings";

// Who checks a card and what each check found (ADR-024). Hermes runs the review itself; these
// records say which Bot was asked, whose work it is while the card lies there, and every verdict.

type CheckRow = typeof cardCheck.$inferSelect;
export type VerdictRow = typeof cardVerdict.$inferSelect;

export async function checkOf(db: Database, cardId: string): Promise<CheckRow | null> {
  const [row] = await db.select().from(cardCheck).where(eq(cardCheck.cardId, cardId));
  return row ?? null;
}

/** Names the Bot that checks the card, or nobody. */
export async function setCheck(
  db: Database,
  cardId: string,
  checkerBotId: string | null,
): Promise<void> {
  if (checkerBotId === null) {
    await db.delete(cardCheck).where(eq(cardCheck.cardId, cardId));
    return;
  }
  await db
    .insert(cardCheck)
    .values({ cardId, checkerBotId })
    .onConflictDoUpdate({ target: cardCheck.cardId, set: { checkerBotId } });
}

/**
 * Records whose work it is, before Hermes gives the card to the checker; null once another Bot
 * takes the work itself over.
 */
export const setMaker = (db: Pick<Database, "update">, cardId: string, makerBotId: string | null) =>
  db.update(cardCheck).set({ makerBotId }).where(eq(cardCheck.cardId, cardId));

/** Every check with a known maker, by card, for a whole board at once. */
export async function checksWithMaker(db: Database): Promise<ReadonlyMap<string, CheckRow>> {
  const rows = await db.select().from(cardCheck).where(isNotNull(cardCheck.makerBotId));
  return new Map(rows.map((row) => [row.cardId, row]));
}

/** The Bot whose work a card is while it lies with its checker; undefined at any other time. */
export const makerOf = (
  card: Pick<BoardCard, "botId">,
  check: CheckRow | null | undefined,
): string | undefined =>
  check?.makerBotId && card.botId === check.checkerBotId && check.makerBotId !== card.botId
    ? check.makerBotId
    : undefined;

/**
 * Whether one of `bots`, those behind a call, is at work on the card: it has it, it did the work
 * that lies with the check, or it was the last to have it. Such a Bot sets no terms for that work.
 */
export const atWorkOn = (
  card: Pick<BoardCard, "botId" | "maker" | "transferTo" | "leftBy">,
  bots: readonly string[],
): boolean =>
  [card.botId, card.maker, card.transferTo, card.leftBy].some(
    (botId) => !!botId && bots.includes(botId),
  );

/** Every judgment of the card's work, oldest first. */
export const verdictsOf = (db: Database, cardId: string): Promise<VerdictRow[]> =>
  db
    .select()
    .from(cardVerdict)
    .where(eq(cardVerdict.cardId, cardId))
    .orderBy(asc(cardVerdict.at), asc(cardVerdict.id));

/** The judgment that stands: the newest one nobody took back. */
export const lastVerdict = (verdicts: readonly VerdictRow[]): VerdictRow | undefined =>
  verdicts.findLast(({ undoneAt }) => undoneAt === null);

/**
 * Which check in a row comes next. Accepted work, a person's return and the last round, after which
 * a person looked, each begin a new count.
 */
export function nextRound(verdicts: readonly VerdictRow[]): number {
  const last = lastVerdict(verdicts);
  const over =
    !last || last.passed || last.byKind !== "bot" || last.round >= CHECK_ROUNDS || last.round < 1;
  return over ? 1 : last.round + 1;
}

/**
 * Whether a card stopped in its check goes on with the Bot that did the work, and not with the
 * check: that check had found it lacking, or the card lies with that Bot since nobody checks it now.
 */
export async function returnsToMaker(
  db: Database,
  cardId: string,
  detail: kanban.CardDetail,
): Promise<boolean> {
  if (detail.task.assignee && detail.task.assignee === kanban.reviewedWork(detail)) return true;
  const began = kanban.lastReview(detail);
  if (began === null || !(await checkOf(db, cardId))) return false;
  const last = lastVerdict(await verdictsOf(db, cardId));
  return last?.begun === began * 1000 && !last.passed;
}

/** Keeps a judgment, in the place of `replaces` when the same check reports again. */
export async function addVerdict(
  db: Database,
  verdict: {
    cardId: string;
    makerBotId: string | null;
    byKind: VerdictRow["byKind"];
    byId: string | null;
    round: number;
    begun?: number;
    passed: boolean;
    lines: CheckedLine[];
    left?: string | null;
    restarted?: RestartedCard[] | null;
  },
  replaces?: string,
): Promise<string> {
  if (replaces) {
    const { lines, passed, left = null } = verdict;
    await db.update(cardVerdict).set({ lines, passed, left }).where(eq(cardVerdict.id, replaces));
    return replaces;
  }
  const id = randomBytes(12).toString("base64url");
  await db.insert(cardVerdict).values({ id, at: new Date(), ...verdict });
  return id;
}

/** The name a Bot goes by in Hermes, by which another Bot of its computer hands it a card. */
export async function profileOf(db: Database, botId: string): Promise<string | null> {
  const [row] = await db
    .select({ profile: botBinding.profile })
    .from(botBinding)
    .where(and(eq(botBinding.botId, botId), isNull(botBinding.retiredAt)));
  return row?.profile ?? null;
}

/**
 * Whether a Bot can check a card: Hermes gives a review only to a Bot of the card's own board, and
 * its run acts for the card's person, who must be allowed to give that Bot work. A run nobody
 * stands behind writes nothing, so it could not report what it found.
 */
export async function canCheck(
  db: Database,
  { cardId, checker, maker }: { cardId: string; checker: string; maker: string | null },
  installationId: string,
): Promise<boolean> {
  if (checker === maker) return false;
  const binding = await activeBinding(db, checker).catch(() => null);
  if (binding?.installationId !== installationId) return false;
  const asker = await authorityOf(db, { kind: "card", cardId });
  return !!asker && (await accessFor({ db }, asker, checker)).may(checker, "assign");
}

/**
 * A card with whose work it is and what its checks found. A judgment from before the task last
 * changed, at `changedAt`, accepts nothing of the task as it is.
 */
export async function withCheck(
  db: Database,
  card: CardView,
  installationId: string,
  changedAt?: Date,
): Promise<CardView> {
  const check = await checkOf(db, card.id);
  if (!check) return card;
  const judged = await verdictsOf(db, card.id);
  // Work sent back by hand is in the card's history, not among its checks.
  const verdicts = judged.filter(({ round }) => round > 0);
  const maker = makerOf(card, check);
  const last = lastVerdict(judged);
  return {
    ...card,
    ...(maker ? { maker } : {}),
    check: {
      botId: check.checkerBotId,
      able: await canCheck(
        db,
        { cardId: card.id, checker: check.checkerBotId, maker: maker ?? card.botId },
        installationId,
      ),
      accepted: last?.passed === true && (!changedAt || last.at > changedAt),
      verdicts: verdicts.map(({ id, byId, round, passed, lines, left, at }) => ({
        id,
        botId: byId,
        round,
        passed,
        lines,
        left,
        at: at.getTime(),
      })),
    },
  };
}
