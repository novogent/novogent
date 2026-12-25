import type { ChoiceSet, ChoiceState } from "@novogent/api/schemas/card-choices";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useApi } from "./api.ts";
import { useWhen } from "./board.ts";
import { errorCodeOf } from "./error-key.ts";

/** The choices under a card's comments; read only while a Bot commented on it. */
export function useCardChoices(cardId: string, enabled: boolean): ChoiceSet[] {
  const { orpc } = useApi();
  const { data } = useQuery({
    ...orpc.cardChoices.list.queryOptions({ input: { id: cardId } }),
    enabled,
    meta: { ownErrorState: true },
  });
  return data ?? [];
}

type Option = ChoiceSet["options"][number];

/** A choice's name, and in one line what a press does or why it does nothing. */
export function useChoiceWords(nameOf: (botId: string) => string) {
  const { t } = useTranslation();
  const { ahead } = useWhen();
  const label = ({ choice, parts, routine }: Option): string => {
    if (choice.do === "give") return t("work.choices.give", { bot: nameOf(choice.botId) });
    if (choice.do === "later") return t("work.choices.later", { time: ahead(choice.until) });
    if (choice.do === "cancel" && parts > 0) return t("work.choices.cancelParts", { count: parts });
    if (choice.do === "pauseRoutine" || choice.do === "resumeRoutine")
      return t(`work.choices.${choice.do}`, { routine: routine ?? t("work.choices.aRoutine") });
    return t(`work.choices.${choice.do}`);
  };
  const REASONS: Record<Exclude<ChoiceState, "open">, string> = {
    done: t("work.choices.already"),
    changed: t("work.choices.changed"),
    busy: t("work.choices.busy"),
    denied: t("work.choices.denied"),
  };
  const effect = ({ choice, state }: Option): string =>
    state !== "open"
      ? REASONS[state]
      : choice.do === "give"
        ? t("work.choices.effects.give", { bot: nameOf(choice.botId) })
        : t(`work.choices.effects.${choice.do}`);
  return { label, effect };
}

/** Carries a choice out, or takes the press back; nothing waits for a model. */
export function usePressChoice(cardId: string) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const settled = {
    onSuccess: (sets: ChoiceSet[]) =>
      queryClient.setQueryData(orpc.cardChoices.list.queryKey({ input: { id: cardId } }), sets),
    onError: (error: unknown) =>
      tell({
        tone: "error",
        text: t(errorCodeOf(error) === "CHOICE_STALE" ? "work.choices.stale" : "board.card.failed"),
      }),
    onSettled: () => {
      for (const queryKey of [orpc.cardChoices.key(), orpc.board.key(), orpc.routines.key()])
        void queryClient.invalidateQueries({ queryKey });
    },
  };
  const press = useMutation({
    mutationFn: (input: { id: string; index: number }) => client.cardChoices.press(input),
    ...settled,
  });
  const undo = useMutation({
    mutationFn: (id: string) => client.cardChoices.undo({ id }),
    ...settled,
  });
  return { press, undo };
}
