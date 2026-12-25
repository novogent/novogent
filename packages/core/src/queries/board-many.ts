import type { BoardCard } from "@novogent/api/schemas/board";
import type { Bot } from "@novogent/api/schemas/bots";
import { MANY_CARDS, type ChangedCards, type ManyMove } from "@novogent/api/schemas/many-cards";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { restoreTarget } from "../index.ts";
import { useApi } from "./api.ts";

type Change = { kind: "move"; to: ManyMove } | { kind: "give"; botId: string | null };

/**
 * Picking several tasks of the board and changing them at once. The notice after a change says how
 * many stayed as they were, and its one Undo takes back every task nobody touched since. `cards` are
 * the ones the board shows, so a picked task that left the board is picked no more.
 */
export function useManyCards(cards: readonly BoardCard[], bots: readonly Bot[]) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const [ids, setIds] = useState<ReadonlySet<string> | null>(null);
  const settle = () => void queryClient.invalidateQueries({ queryKey: orpc.board.key() });
  const failed = () => tell({ tone: "error", text: t("board.many.failed") });
  const undo = useMutation(
    orpc.board.undoMany.mutationOptions({
      onSuccess: ({ undone, left }) =>
        tell({
          tone: undone > 0 ? "success" : "error",
          text: [
            undone > 0 ? t("board.many.undone", { count: undone }) : null,
            left > 0 ? t("board.many.left", { count: left }) : null,
          ]
            .filter(Boolean)
            .join(" "),
        }),
      onError: failed,
      onSettled: settle,
    }),
  );
  const said = (change: Change, count: number): string => {
    if (change.kind === "give") {
      const bot = bots.find(({ id }) => id === change.botId);
      return change.botId
        ? t("board.many.given", { count, bot: bot?.name ?? t("board.unknownBot") })
        : t("board.many.takenOff", { count });
    }
    return change.to === "archived"
      ? t("board.many.archived", { count })
      : t("board.many.moved", { count, column: t(`board.columns.${change.to}`) });
  };
  const takeBack = (change: Change, changed: ChangedCards["cards"]) =>
    undo.mutate({
      cards: changed.map(({ id, mark, was }) => ({
        id,
        mark,
        back:
          change.kind === "give"
            ? { kind: "give" as const, botId: was.botId }
            : {
                kind: "move" as const,
                to: restoreTarget(was.status),
                ...(was.until ? { until: was.until } : {}),
              },
      })),
    });
  const change = useMutation(
    orpc.board.changeMany.mutationOptions({
      onSuccess: ({ cards: changed, skipped }, input) => {
        const words = [
          changed.length > 0 ? said(input.change, changed.length) : null,
          skipped > 0 ? t("board.many.skipped", { count: skipped }) : null,
        ].filter(Boolean);
        if (words.length > 0)
          tell({
            tone: changed.length > 0 ? "success" : "error",
            text: words.join(" "),
            ...(changed.length > 0
              ? {
                  action: {
                    label: t("board.card.undo"),
                    onPress: () => takeBack(input.change, changed),
                  },
                }
              : {}),
          });
        setIds(null);
      },
      onError: failed,
      onSettled: settle,
    }),
  );
  const picked = ids ? cards.filter(({ id }) => ids.has(id)) : [];
  const apply = (next: Change) => {
    if (picked.length > 0 && !change.isPending)
      change.mutate({ ids: picked.map(({ id }) => id), change: next });
  };
  return {
    picking: ids !== null,
    picked,
    pending: change.isPending,
    /** Starts picking, with one task picked when it was pressed for that. */
    start: (id?: string) => setIds(new Set(id ? [id] : [])),
    stop: () => setIds(null),
    has: (id: string) => ids?.has(id) ?? false,
    toggle: (id: string) =>
      setIds((was) => {
        const next = new Set(was);
        if (!next.delete(id) && next.size < MANY_CARDS) next.add(id);
        return next;
      }),
    /** Picks every task of those shown, up to as many as one change takes. */
    all: (shown: readonly BoardCard[]) =>
      setIds(new Set(shown.slice(0, MANY_CARDS).map(({ id }) => id))),
    move: (to: ManyMove) => apply({ kind: "move", to }),
    give: (botId: string | null) => apply({ kind: "give", botId }),
  };
}

export type ManyCards = ReturnType<typeof useManyCards>;
