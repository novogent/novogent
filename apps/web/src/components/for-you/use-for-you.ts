import type { DecisionView } from "@novogent/api/schemas/company";
import type { BlockedCard } from "@novogent/api/schemas/hub";
import type { ShownRequest } from "@novogent/core";
import { useQuery } from "@tanstack/react-query";

import { useHubBoard } from "@/components/company/blocked-card";
import { needKind } from "@/components/roster/row";
import { useWaitingEntries, type WaitingEntry } from "@/components/roster/waiting";
import { useShell } from "@/components/shell/shell-context";
import { orpc } from "@/utils/orpc";

import { decisionKind, type AskKind } from "./ask-card";

/**
 * What waits for the person, as For you lists it: the company decisions waiting for a person, each
 * Bot asking in its chat, each card a Bot blocked on a person on the board, and each person asking
 * to message a Bot. `count` is what is still theirs to do, the number the For you tab carries; a
 * request just allowed stays as its receipt.
 */
export function useForYou() {
  const { roster, access } = useShell();
  const decisions = useQuery({
    ...orpc.company.decisions.queryOptions({ input: { status: "pending", limit: 100 } }),
    meta: { ownErrorState: true },
  });
  const board = useHubBoard();
  const pending = decisions.data?.decisions ?? [];
  const blocked = board.data?.blocked ?? [];
  const open = access.requests.filter((request) => !request.allowed).length;
  return {
    decisions,
    board,
    pending,
    blocked,
    waiting: roster.waiting,
    requests: access.requests,
    count: pending.length + roster.waiting.length + blocked.length + open,
  };
}

/** The address prefix of a decision For you opens: `decision:<id>`. */
export const DECISION = "decision:";

/**
 * One thing waiting for the person, by what answers it: a company decision, a Bot's ask in its
 * chat, a card a Bot blocked on the board, or a person asking to message a Bot. `key` is what For
 * you's `open` names; `open` turns false once it is answered on the page, and the row keeps its
 * place until the page is left.
 */
export type Waits = { key: string; kind: AskKind; at: number; open: boolean } & (
  | { type: "decision"; view: DecisionView }
  | { type: "ask"; entry: WaitingEntry }
  | { type: "card"; card: BlockedCard }
  | { type: "request"; request: ShownRequest }
);

/** For you's list, newest first: every waiting item, with the asks' own answered state. */
export function useWaitItems() {
  const { roster } = useShell();
  const forYou = useForYou();
  const asks = useWaitingEntries(forYou.waiting);
  const askedAt = (botId: string) => roster.rows.find((row) => row.id === botId)?.at ?? 0;
  const items: Waits[] = [
    ...forYou.pending.map((view): Waits => ({
      key: `${DECISION}${view.id}`,
      type: "decision",
      kind: decisionKind(view),
      at: view.createdAt,
      open: true,
      view,
    })),
    ...asks.entries.map((entry): Waits => ({
      key: `ask:${entry.card.bot.id}:${entry.card.ask.id}`,
      type: "ask",
      kind: needKind(entry.card.need),
      at: askedAt(entry.card.bot.id),
      open: entry.done === null,
      entry,
    })),
    // Whatever its kind, a blocked card waits on the person's answer.
    ...forYou.blocked.map((card): Waits => ({
      key: `card:${card.id}`,
      type: "card",
      kind: "question",
      at: card.since ?? 0,
      open: true,
      card,
    })),
    ...forYou.requests.map((request): Waits => ({
      key: `request:${request.botId}:${request.platform}:${request.requestId}`,
      type: "request",
      kind: "permission",
      at: request.at,
      open: !request.allowed,
      request,
    })),
  ].sort((a, b) => b.at - a.at);
  return { ...forYou, asks, items };
}
