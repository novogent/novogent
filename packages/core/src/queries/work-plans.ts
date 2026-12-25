import type { PlanPart, WorkPlan } from "@novogent/api/schemas/work-plans";
import { joinList, useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { planGroups } from "../index.ts";
import { useApi } from "./api.ts";

/** The plan a card is a part of; null once read for a card on its own. */
export function usePlanOfCard(cardId: string) {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.workPlans.ofCard.queryOptions({ input: { cardId } }),
    meta: { ownErrorState: true },
  });
}

/** The plan a Bot's step in a chat handed over, found by the title it gave it and its moment (ms). */
export function usePlanOfStep(botId: string, title: string | null, at?: number) {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.workPlans.ofStep.queryOptions({
      input: { botId, title: title ?? "", ...(at === undefined ? {} : { at: Math.round(at) }) },
    }),
    enabled: Boolean(title),
    meta: { ownErrorState: true },
  });
}

/** Who does the parts and in what order: "Ada and Bora, then Can". */
export function usePlanOrder() {
  const { t, i18n } = useTranslation();
  return (parts: readonly PlanPart[], nameOf: (botId: string | null) => string): string =>
    planGroups(parts)
      .map((group) => {
        const names = [...new Set(group.map(({ botId }) => nameOf(botId)))];
        const last = names.at(-1) ?? "";
        return names.length < 2
          ? last
          : t("work.plan.and", { first: joinList(names.slice(0, -1), i18n.language), last });
      })
      .reduce((first, next) => t("work.plan.order", { first, next }));
}

/** Holds a plan's open parts, or goes on with its held and failed ones; Undo is the other. */
export function useChangePlan() {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ plan, to }: { plan: Pick<WorkPlan, "id">; to: "stop" | "resume" }) =>
      client.workPlans[to]({ id: plan.id }),
    onSuccess: ({ changed, left }, { to }) =>
      tell({
        ...(left > 0 ? { tone: "error" as const } : {}),
        text:
          left > 0
            ? t("work.plan.left", { count: left })
            : t(`work.plan.${to === "stop" ? "stopped" : "resumed"}`, { count: changed }),
      }),
    onError: () => tell({ tone: "error", text: t("work.plan.failed") }),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: orpc.workPlans.key() });
      void queryClient.invalidateQueries({ queryKey: orpc.board.key() });
    },
  });
}
