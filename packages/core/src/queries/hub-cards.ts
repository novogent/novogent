import type { BotCard, CardRating } from "@novogent/api/schemas/cards";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { deadlineState, postponeChoices, type PostponeChoice } from "../index.ts";
import { useApi } from "./api.ts";
import { useWhenBack } from "./put-off.ts";

/** A body longer than this starts folded, with a way to read it all. */
export const HUB_CARD_FOLD = 320;

/** The cards Bots raised for the person: the morning brief, follow-ups and deadlines. */
export function useHubCards() {
  const { orpc } = useApi();
  return useQuery({ ...orpc.cards.list.queryOptions(), meta: { ownErrorState: true } });
}

/**
 * What a person does with a card a Bot raised: rate it, postpone it or mark it done, with Undo for
 * the last two; a failure says so and changes nothing. `due` is its deadline in words, if it has one.
 */
export function useHubCard(card: BotCard) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const when = useWhenBack();
  const refresh = () => queryClient.invalidateQueries({ queryKey: orpc.cards.list.key() });
  const failed = () => tell({ tone: "error", text: t("company.cards.failed") });
  const restore = () => void client.cards.restore({ id: card.id }).then(refresh).catch(failed);
  const undo = { label: t("company.cards.undo"), onPress: restore };
  const rate = useMutation({
    mutationFn: (rating: CardRating | null) => client.cards.rate({ id: card.id, rating }),
    onSuccess: () => void refresh(),
    onError: failed,
  });
  const postpone = useMutation({
    mutationFn: (until: number) => client.cards.postpone({ id: card.id, until }),
    onSuccess: (saved) => {
      void refresh();
      tell({ text: t("company.cards.postponedToast", { when: when(saved.showAt) }), action: undo });
    },
    onError: failed,
  });
  const done = useMutation({
    mutationFn: () => client.cards.done({ id: card.id }),
    onSuccess: () => {
      void refresh();
      tell({ text: t("company.cards.doneToast"), action: undo });
    },
    onError: failed,
  });
  const state = card.dueAt === null ? null : deadlineState(card.dueAt, Date.now());
  return {
    busy: rate.isPending || postpone.isPending || done.isPending,
    rate: (rating: CardRating) => rate.mutate(card.rating === rating ? null : rating),
    /** To a time, or to a choice worked out at the moment it is picked; for this person alone. */
    postpone: (to: PostponeChoice | number) => {
      const until =
        typeof to === "number"
          ? to
          : postponeChoices(Date.now()).find((one) => one.choice === to)?.until;
      if (until) postpone.mutate(until);
    },
    /** Shows a card the person postponed again now. */
    bringBack: restore,
    done: () => done.mutate(),
    due:
      card.dueAt === null || state === null
        ? null
        : {
            state,
            text: t(state === "overdue" ? "company.cards.overdue" : "company.cards.due", {
              when: when(card.dueAt),
            }),
          },
  };
}
