import type { BudgetStopper } from "@novogent/api/schemas/budget";
import type { MissedRoutines, WorkPlea } from "@novogent/api/schemas/pleas";
import { joinList, useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

import { useApi } from "./api.ts";
import { useResumeBot } from "./budget.ts";
import { usePause } from "./bots-pause.ts";
import type { NameOfBot } from "./decisions.ts";
import { useRunAgain } from "./routines.ts";
import { useAccessStatus } from "./settings.ts";

const NO_PLEAS: WorkPlea[] = [];
const NO_MISSED: MissedRoutines[] = [];

/** Why a Bot takes no work now, in a sentence that names it. */
export function useStopWords(): (by: BudgetStopper, name: string) => string {
  const { t } = useTranslation();
  return useCallback(
    (by, name) => {
      switch (by) {
        case "company":
          return t("chat.budgetStoppedCompany", { name });
        case "team":
          return t("chat.budgetStoppedTeam", { name });
        case "teamPause":
          return t("chat.teamPaused", { name });
        case "plan":
          return t("chat.planStopped", { name });
        case "bot":
          return t("chat.budgetStopped", { name });
      }
    },
    [t],
  );
}

function usePleas(enabled = true): WorkPlea[] {
  const { orpc } = useApi();
  const list = useQuery({
    ...orpc.budget.pleas.queryOptions(),
    enabled,
    meta: { ownErrorState: true },
  });
  return list.data ?? NO_PLEAS;
}

/**
 * Asking the owners to let a stopped Bot work again, from its chat. Null for an owner, who ends the
 * stop. `everyBot` says that the workspace is paused, whose one item counts for every Bot.
 */
export function useAskOwner(botId: string, everyBot: boolean) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const { data: access, owner } = useAccessStatus();
  const pleas = usePleas(!owner);
  const failed = () => tell({ tone: "error", text: t("chat.held.askFailed") });
  const ask = useMutation(
    orpc.budget.askOwner.mutationOptions({
      onError: failed,
      onSettled: () => {
        void queryClient.invalidateQueries({ queryKey: orpc.budget.pleas.key() });
        void queryClient.invalidateQueries({ queryKey: orpc.budget.state.key() });
      },
    }),
  );
  if (!access || owner) return null;
  return {
    asked: pleas.some((plea) => plea.botId === (everyBot ? null : botId)),
    asking: ask.isPending,
    ask: () => ask.mutate({ botId }),
  };
}

/** What people ask this owner to end, one item for each stopped Bot; empty for anyone else. */
export function useWorkPleas(): WorkPlea[] {
  const { owner } = useAccessStatus();
  const pleas = usePleas(owner);
  return owner ? pleas : NO_PLEAS;
}

/** One wish in words, with the press that lets the Bot, or every Bot, work again. */
export function useWorkPlea({ botId, people }: WorkPlea, botName: NameOfBot) {
  const { t, i18n } = useTranslation();
  const { orpc } = useApi();
  const words = useStopWords();
  const name = botId === null ? "" : botName(botId);
  const budget = useQuery({ ...orpc.budget.state.queryOptions(), meta: { ownErrorState: true } });
  const by = budget.data?.bots.find((bot) => bot.botId === botId)?.stoppedBy ?? null;
  const one = useResumeBot(botId ?? "", name);
  const every = usePause();
  const names = joinList(
    people.map((person) => person.name),
    i18n.language,
  );
  return {
    title: botId === null ? t("company.pause.title") : t("shell.forYou.plea.title", { name }),
    lines: [
      by ? words(by, name) : null,
      t(botId === null ? "shell.forYou.plea.asksEveryBot" : "shell.forYou.plea.asks", {
        count: people.length,
        names,
      }),
    ].filter((line) => line !== null),
    resumeLabel: t(
      botId === null ? "shell.forYou.plea.resumeEveryBot" : "shell.forYou.plea.resume",
    ),
    resuming: botId === null ? every.busy : one.isPending,
    resume: () => (botId === null ? every.resume() : one.mutate()),
    /** A monthly limit stopped it, which can be raised instead. */
    raisable: by === "bot" || by === "team" || by === "company",
  };
}

/** The routines Bots missed while they were stopped, for an owner; empty for anyone else. */
export function useMissedRoutines(): MissedRoutines[] {
  const { orpc } = useApi();
  const { owner } = useAccessStatus();
  const list = useQuery({
    ...orpc.budget.missed.queryOptions(),
    enabled: owner,
    meta: { ownErrorState: true },
  });
  return (owner ? list.data : null) ?? NO_MISSED;
}

/** Runs a missed routine now or leaves it; either takes it off the list. */
export function useMissed(botId: string) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const again = useRunAgain();
  const leave = useMutation(
    orpc.budget.leaveMissed.mutationOptions({
      onError: () => tell({ tone: "error", text: t("shell.forYou.repair.notDismissed") }),
      onSettled: () => void queryClient.invalidateQueries({ queryKey: orpc.budget.missed.key() }),
    }),
  );
  return {
    pending: (routineId: string) => again.pending({ botId, routineId }),
    run: (routineId: string) =>
      again.start({ botId, routineId }, () => leave.mutate({ botId, routineId })),
    leaving: leave.isPending,
    leaveAll: () => leave.mutate({ botId }),
  };
}
