import { kanban, type HermesApi } from "@novogent/hermes";

import type { BlockedCard, HubBoard } from "../schemas/hub";

// The Hub (ADR-024) reads and never stores: decisions, goals and the Bots' live state come from
// their own procedures, and this module adds what only Hermes's board knows.

type BoardApi = Pick<HermesApi, "request">;

/** A card the board no longer has. */
export class CardNotFound extends Error {}

/** A card that is no longer blocked: another person answered it, or its Bot moved on. */
export class CardMoved extends Error {}

const ms = (seconds: number | null | undefined) =>
  typeof seconds === "number" ? seconds * 1000 : null;

const kindOf = (value: string | null | undefined): BlockedCard["kind"] =>
  value === "needs_input" || value === "capability" || value === "transient" ? value : "other";

/** The cards blocked on a person and the cards Bots work on now. */
export async function readBoard(api: BoardApi): Promise<HubBoard> {
  const [blocked, workers] = await Promise.all([
    kanban.blockedOnPerson(api),
    kanban.activeWorkers(api),
  ]);
  return {
    blocked: blocked.map(({ card, reason, since }) => ({
      id: card.id,
      title: card.title,
      botId: card.assignee ?? null,
      kind: kindOf(card.block_kind),
      reason,
      since: ms(since),
    })),
    working: workers.map((worker) => ({
      id: worker.task_id,
      title: worker.task_title ?? "",
      botId: worker.task_assignee ?? worker.profile ?? null,
      startedAt: ms(worker.started_at),
    })),
    boardRead: true,
  };
}

/**
 * Answers a card blocked on a person: the answer becomes a comment in the person's name, which the
 * card's worker reads when it wakes, and Hermes unblocks the card back to where it left off.
 */
export async function answerCard(
  api: BoardApi,
  input: { id: string; text: string },
  author: string,
): Promise<{ id: string }> {
  const card = await kanban.readCard(api, input.id);
  if (!card) throw new CardNotFound(input.id);
  if (card.status !== "blocked") throw new CardMoved(input.id);
  await kanban.comment(api, card.id, input.text, author);
  await kanban.makeReady(api, card.id);
  return { id: card.id };
}
