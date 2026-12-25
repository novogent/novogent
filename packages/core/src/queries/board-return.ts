import type { CardView, Restarts } from "@novogent/api/schemas/board";
import { joinList, useTranslation } from "@novogent/i18n";
import { useMutation, useQuery } from "@tanstack/react-query";

import { useApi } from "./api.ts";
import { useCardChange } from "./board.ts";
import { useSentLine } from "./earlier-sends.ts";

/**
 * Sends a finished card back with what is wrong. The later cards that start over are read first, so
 * they are named before anything moves; one press of Undo puts them all back where they stood.
 */
export function useSendBack(card: Pick<CardView, "id" | "title">, onSent: () => void) {
  const { t, i18n } = useTranslation();
  const { orpc, tell } = useApi();
  const change = useCardChange(card.id);
  const sentLine = useSentLine();
  const later = useQuery({
    ...orpc.board.restarts.queryOptions({ input: { id: card.id } }),
    // The board moves on while the sheet is closed, so an earlier answer is no answer.
    gcTime: 0,
    retry: 1,
    meta: { ownErrorState: true },
  });
  const undo = useMutation(
    orpc.board.undoSendBack.mutationOptions({
      onSuccess: ({ card: back, left }) => {
        change.settle(back);
        tell(
          left === 0
            ? { tone: "success", text: t("board.sendBack.undone") }
            : {
                tone: "error",
                text:
                  left === null
                    ? t("board.sendBack.undoUnread")
                    : t("board.sendBack.undoPart", { count: left }),
              },
        );
      },
      onError: change.failed,
    }),
  );
  const send = useMutation(
    orpc.board.sendBack.mutationOptions({
      onSuccess: (next) => {
        change.settle(next);
        const more = later.data ? later.data.cards.length + later.data.hidden > 0 : true;
        tell({
          tone: "success",
          text: t(more ? "board.sendBack.sentWithLater" : "board.sendBack.sent"),
          action: { label: t("board.card.undo"), onPress: () => undo.mutate({ id: card.id }) },
        });
        onSent();
      },
      onError: change.failed,
    }),
  );
  return {
    /** Which later cards start over, in one line; null while it is read or when there are none. */
    line: later.isError
      ? t("board.sendBack.unread")
      : later.data
        ? restartLine(later.data, (names) => joinList(names, i18n.language), t)
        : null,
    /** The list could not be read, so the person sends without knowing which cards start over. */
    unread: later.isError,
    /** That messages may have gone out already, when Novogent saw any. */
    sent: sentLine(later.data?.sends ?? 0),
    reading: later.isPending,
    pending: send.isPending,
    send: (reason: string) => send.mutate({ id: card.id, reason }),
  };
}

function restartLine(
  { cards, hidden }: Restarts,
  join: (names: string[]) => string,
  t: ReturnType<typeof useTranslation>["t"],
): string | null {
  const others = hidden > 0 ? [t("board.sendBack.hidden", { count: hidden })] : [];
  const names = [...cards.map(({ title }) => title), ...others];
  return names.length > 0 ? t("board.sendBack.restarts", { cards: join(names) }) : null;
}
