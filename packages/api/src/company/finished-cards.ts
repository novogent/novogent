import { randomUUID } from "node:crypto";

import { entryMoment, recordChange, type Actor } from "@novogent/db/audit";
import { z } from "zod";

import { foldText } from "../schemas/fold-text";
import { seesCard } from "../access/filters";
import type { ArchivedCards, BoardCard } from "../schemas/board";
import { latestEntry, NotUndoable } from "./audit";
import { CardGone, CardRefused } from "./board";
import { bringBack } from "./card-returns";
import {
  companyArchive,
  companyBoard,
  companyCard,
  update,
  withCompanyCard,
  type Reader,
} from "./company-board";
import type { CompanySource } from "./installations";

// Finished cards leave the board by themselves (ADR-024): Hermes keeps an archive and never fills
// it, so the server looks once an hour and writes each look down as one change with one undo.

const HOUR_MS = 60 * 60_000;
/** Two weeks, so a person who looks back over a week still finds the work on the board. */
export const FINISHED_MS = 14 * 24 * HOUR_MS;
/** The most cards one look puts away; the next one takes the rest. */
const AT_ONCE = 50;
/** The most cards one search of the archive answers with. */
const FOUND = 100;

/** One look that put finished cards away; the record is the look's own, so each undoes by itself. */
export const CARDS_ARCHIVED = "cardsArchived";
export const archivedCardsValue = z.object({
  cards: z.array(z.object({ id: z.string(), title: z.string() })),
});
type Archived = z.infer<typeof archivedCardsValue>["cards"];

/** Puts a finished card away unless open work still waits on it, whose Bot reads its result. */
function putAway(source: CompanySource, id: string): Promise<boolean> {
  return withCompanyCard(source, id, async (home, native) => {
    const card = await companyCard(source, id);
    const needed = card.links.some(
      ({ relation, status }) =>
        relation === "waitedBy" && status !== "done" && status !== "archived",
    );
    if (card.status !== "done" || needed) return false;
    await update(source, home, native, { status: "archived" });
    return true;
  });
}

/** The look for cards finished two weeks ago, at most once an hour. */
export function followFinished(source: CompanySource, log: (line: string) => void) {
  let next = 0;
  return async (now = Date.now()) => {
    if (now < next) return;
    next = now + HOUR_MS;
    try {
      const { columns } = await companyBoard(source);
      const over = (columns.find(({ status }) => status === "done")?.cards ?? [])
        .filter(({ transferTo, completedAt }) => !transferTo && completedAt !== null)
        .filter(({ completedAt }) => now - (completedAt ?? now) >= FINISHED_MS)
        // The first to finish goes first, so a later card never waits on one still on the board.
        .sort((a, b) => (a.completedAt ?? 0) - (b.completedAt ?? 0));
      const cards: Archived = [];
      for (const { id, title } of over) {
        if (cards.length === AT_ONCE) break;
        const away = await putAway(source, id).catch((error: unknown) => {
          log(`company: a finished card stays on the board (${String(error)})`);
          return false;
        });
        if (away) cards.push({ id, title });
      }
      if (cards.length > 0) await record(source, { kind: "system", id: null }, randomUUID(), cards);
    } catch (error) {
      log(`company: finished cards were not put away (${String(error)})`);
    }
  };
}

async function record(
  { db }: CompanySource,
  actor: Actor,
  subjectId: string,
  cards: Archived,
  undoes: string | null = null,
) {
  await db.transaction(async (tx) => {
    await recordChange(tx, {
      actor,
      at: await entryMoment(tx),
      subject: CARDS_ARCHIVED,
      subjectId,
      before: null,
      after: { cards },
      undoes,
    });
  });
}

/**
 * Brings the cards of one look back as they were, when `id` is such an entry. `left` counts the ones
 * that stay put away, because a Bot works on a later card that would start over. A card deleted since
 * is passed over, so it does not keep the others from coming back.
 */
export async function undoArchived(
  source: CompanySource,
  actor: Actor,
  id: string,
  name: string,
): Promise<{ left: number } | null> {
  const entry = await latestEntry(source.db, id, CARDS_ARCHIVED);
  if (!entry) return null;
  if (entry.undoes !== null) throw new NotUndoable(id);
  const back: Archived = [];
  let left = 0;
  // In the order they went, which is the order they were finished in.
  for (const card of archivedCardsValue.parse(entry.after).cards)
    try {
      if ((await companyCard(source, card.id)).status !== "archived") continue;
      await bringBack(source, card.id, name);
      back.push(card);
    } catch (error) {
      if (error instanceof CardGone) continue;
      if (!(error instanceof CardRefused)) throw error;
      left += 1;
    }
  await record(source, actor, entry.subjectId, back, entry.id);
  return { left };
}

const endedAt = (card: BoardCard) => card.completedAt ?? card.createdAt ?? 0;

/** The archived cards the caller may see whose title or result holds every word, newest first. */
export async function archivedCards(source: Reader, query: string): Promise<ArchivedCards> {
  const words = foldText(query).folded.split(/\s+/).filter(Boolean);
  const found = (await companyArchive(source))
    .filter((card) => seesCard(source.access, card))
    .filter((card) => {
      const { folded } = foldText(`${card.title}\n${card.summary ?? ""}`);
      return words.every((word) => folded.includes(word));
    })
    .sort((a, b) => endedAt(b) - endedAt(a));
  return { cards: found.slice(0, FOUND), total: found.length };
}
