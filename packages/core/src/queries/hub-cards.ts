import type { BotCard, CardRating, CardReason, RateCardInput } from "@novogent/api/schemas/cards";
import { RULE_TITLE_MAX } from "@novogent/api/schemas/rules";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { deadlineState, postponeChoices, type PostponeChoice } from "../index.ts";
import { useApi } from "./api.ts";
import { useWhenBack } from "./put-off.ts";
import { useRuleError } from "./rules.ts";

/** A body longer than this starts folded, with a way to read it all. */
export const HUB_CARD_FOLD = 320;

/** The cards Bots raised for the person: the morning brief, follow-ups and deadlines. */
export function useHubCards() {
  const { orpc } = useApi();
  return useQuery({ ...orpc.cards.list.queryOptions(), meta: { ownErrorState: true } });
}

/**
 * What a person does with a card a Bot raised: rate it, say why it was no use, postpone it or mark
 * it done, with Undo for the last two; a failure says so and changes nothing. `due` is its deadline
 * in words, if it has one.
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
    mutationFn: (said: Omit<RateCardInput, "id">) => client.cards.rate({ id: card.id, ...said }),
    onSuccess: () => void refresh(),
    onError: failed,
  });
  const why = (said: { reason?: CardReason | null; note?: string | null }) =>
    rate.mutate({
      rating: "not_helpful",
      reason: card.reason ?? null,
      note: card.note ?? null,
      ...said,
    });
  const ruleError = useRuleError();
  const [kept, setKept] = useState(false);
  const never = useMutation({
    mutationFn: () =>
      client.rules.save({
        title: t("company.cards.never.rule").slice(0, RULE_TITLE_MAX),
        text: t("company.cards.never.text", { title: card.title }),
      }),
    onSuccess: ({ id }) => {
      setKept(true);
      const readAgain = () => queryClient.invalidateQueries({ queryKey: orpc.rules.key() });
      void readAgain();
      const takeBack = async () => {
        const rule = (await client.rules.list({})).rules.find((each) => each.id === id);
        if (rule) await client.rules.remove({ id, updatedAt: rule.updatedAt });
        setKept(false);
        await readAgain();
      };
      tell({
        text: t("company.cards.never.saved"),
        action: {
          label: t("company.cards.undo"),
          onPress: () => void takeBack().catch(failed),
        },
      });
    },
    onError: (error) => tell({ tone: "error", text: ruleError(error) }),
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
    rate: (rating: CardRating) => rate.mutate({ rating: card.rating === rating ? null : rating }),
    /** Says why it was no use, or takes that reason back. */
    because: (reason: CardReason) => why({ reason: card.reason === reason ? null : reason }),
    explain: (note: string) => why({ note: note.trim() || null }),
    /** A working rule of the person's own, which holds when a Bot works for them. */
    never: { save: () => never.mutate(), busy: never.isPending, kept },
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
