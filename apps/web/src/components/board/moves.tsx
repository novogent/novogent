import type { Board, CardStatus, CardView } from "@novogent/api/schemas/board";
import { cardMoves, moveOnBoard, restoreTarget, type CardMove } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Archive, ArrowRight } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "sonner";

import { Sheet } from "@/components/bot-page/sheet";
import { MenuItem, MenuSeparator } from "@/components/shell/menu";
import { orpc } from "@/utils/orpc";

import { useWhen } from "./parts";

export const errorCode = (error: unknown) =>
  typeof error === "object" && error && "code" in error ? String(error.code) : null;

/** Writes the answer of a card change into the cache and tells the person what happened. */
export function useCardChange(id: string) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  return {
    recheck: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: orpc.board.card.queryKey({ input: { id } }) }),
        queryClient.invalidateQueries({ queryKey: orpc.board.list.key() }),
      ]),
    settle: (card: CardView) => {
      queryClient.setQueryData(orpc.board.card.queryKey({ input: { id } }), card);
      void queryClient.invalidateQueries({ queryKey: orpc.board.list.key() });
    },
    failed: (error: unknown) =>
      toast.error(
        errorCode(error) === "CARD_REFUSED" ? t("board.card.refused") : t("board.card.failed"),
      ),
  };
}

/**
 * Moves a card the way the board and the card page both do: the board shows the move at once,
 * Hermes's answer replaces it (or puts the card back with the refusal), and the toast undoes it.
 */
export function useMoveCard() {
  const { t } = useTranslation();
  const when = useWhen();
  const queryClient = useQueryClient();
  const listKey = orpc.board.list.queryKey();
  const mutation = useMutation(
    orpc.board.move.mutationOptions({
      onMutate: async (input) => {
        await queryClient.cancelQueries({ queryKey: listKey });
        const before = queryClient.getQueryData<Board>(listKey);
        if (before) queryClient.setQueryData(listKey, moveOnBoard(before, input.id, input.to));
        return { before, optimistic: queryClient.getQueryData<Board>(listKey) };
      },
      onError: (error, _input, context) => {
        // A board refresh may already have restored another computer's cards.
        if (context?.before && queryClient.getQueryData<Board>(listKey) === context.optimistic)
          queryClient.setQueryData(listKey, context.before);
        toast.error(
          errorCode(error) === "CARD_REFUSED" ? t("board.card.refused") : t("board.card.failed"),
        );
      },
      onSuccess: (card) => {
        queryClient.setQueryData(orpc.board.card.queryKey({ input: { id: card.id } }), card);
      },
      onSettled: () => void queryClient.invalidateQueries({ queryKey: orpc.board.list.key() }),
    }),
  );

  // A transfer can start while a menu, a sheet or an undo toast is still open.
  const transferring = (id: string) => {
    const detail = queryClient.getQueryData<CardView>(orpc.board.card.queryKey({ input: { id } }));
    const board = queryClient.getQueryData<Board>(listKey);
    const listed = board?.columns.flatMap((column) => column.cards).find((card) => card.id === id);
    return (listed ?? detail)?.transferTo;
  };
  const move = (
    card: { id: string; status: CardStatus; until?: number | null },
    to: CardMove,
    /** Why it waits, and when a card put off comes back by itself (ms). */
    { reason, until }: { reason?: string; until?: number } = {},
  ) => {
    if (transferring(card.id)) return;
    const before = card.status;
    mutation.mutate(
      { id: card.id, to, ...(reason ? { reason } : {}), ...(until ? { until } : {}) },
      {
        onSuccess: (next) => {
          const undo = {
            label: t("board.card.undo"),
            onClick: () => {
              if (transferring(card.id)) return;
              const back = restoreTarget(before);
              const later = back === "scheduled" && card.until && card.until > Date.now();
              mutation.mutate({
                id: card.id,
                to: back,
                ...(later && card.until ? { until: card.until } : {}),
              });
            },
          };
          toast.success(
            to === "archived"
              ? t("board.card.archived")
              : next.until
                ? t("board.putOff.done", { time: when.ahead(next.until) })
                : t("board.card.moved", { column: t(`board.columns.${next.status}`) }),
            { action: undo },
          );
        },
      },
    );
  };
  return { move, pending: mutation.isPending };
}

/**
 * The moves Hermes takes from where a card stands, as menu items, then Archive unless the caller
 * has its own. Waiting on a person asks for the reason first, so the caller decides what a pick does.
 */
export function MoveItems({
  status,
  onPick,
  archive = true,
}: {
  status: CardStatus;
  onPick: (to: CardMove) => void;
  archive?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <>
      {cardMoves(status).map((to) => (
        <MenuItem
          key={to}
          data-move={to}
          icon={<ArrowRight aria-hidden />}
          onClick={() => onPick(to)}
        >
          {t(`board.columns.${to}`)}
        </MenuItem>
      ))}
      {archive && status !== "archived" ? (
        <>
          <MenuSeparator />
          <MenuItem
            data-move="archived"
            icon={<Archive aria-hidden />}
            onClick={() => onPick("archived")}
          >
            {t("board.card.archive")}
          </MenuItem>
        </>
      ) : null}
    </>
  );
}

/** Asks what a card waits for before it is marked as waiting on a person. */
export function BlockSheet({
  title,
  onOpenChange,
  onBlock,
}: {
  title: string;
  onOpenChange: (open: boolean) => void;
  onBlock: (reason: string) => void;
}) {
  const { t } = useTranslation();
  const formId = useId();
  const [reason, setReason] = useState("");
  return (
    <Sheet
      open
      onOpenChange={onOpenChange}
      title={title}
      footer={
        <Button variant="primary" size="lg" type="submit" form={formId}>
          {t("board.card.block")}
        </Button>
      }
    >
      <form
        id={formId}
        onSubmit={(event) => {
          event.preventDefault();
          onBlock(reason.trim());
        }}
      >
        <Field label={t("board.card.blockReason")} hint={t("board.card.blockReasonHint")}>
          {({ id, describedBy }) => (
            <Input
              id={id}
              value={reason}
              maxLength={2000}
              aria-describedby={describedBy}
              onChange={(event) => setReason(event.target.value)}
            />
          )}
        </Field>
      </form>
    </Sheet>
  );
}
