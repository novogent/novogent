import type { BudgetScope, BudgetState } from "@novogent/api/schemas/budget";
import { latinDigits } from "@novogent/api/schemas/fold-text";
import type {
  SetLimitInput,
  WorkLimits,
  WorkLimitStanding,
} from "@novogent/api/schemas/work-limits";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import {
  firstLimit,
  limitStep,
  untilTime,
  usualTimes,
  usualUse,
  type LimitPeriod,
} from "../index.ts";
import { useApi } from "./api.ts";
import type { NameOfBot } from "./decisions.ts";
import { useNumbers } from "./settings-numbers.ts";
import { useAccessStatus } from "./settings.ts";

/** Starts a press on a step adds or takes from the limit on them. */
export const STARTS_STEP = 50;

/** The limits on work, for whoever may change budgets. */
export function useWorkLimits() {
  const { orpc } = useApi();
  const { may } = useAccessStatus();
  return useQuery({
    ...orpc.budget.limits.queryOptions(),
    enabled: may("budget"),
    meta: { ownErrorState: true },
  });
}

/** Writes a limit, says what it did and offers to put back what stood before. */
function useWriteLimit(onDone?: () => void) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const write = async (input: SetLimitInput) => {
    queryClient.setQueryData(orpc.budget.limits.queryKey(), await client.budget.setLimit(input));
    void queryClient.invalidateQueries({ queryKey: orpc.company.audit.key() });
  };
  const failed = () => tell({ tone: "error", text: t("company.budget.limits.saveFailed") });
  return useMutation({
    mutationFn: ({ next }: { next: SetLimitInput; before: SetLimitInput }) => write(next),
    onSuccess: (_, { next, before }) => {
      const removed = next.amount === null && next.of === "use";
      tell({
        text: t(removed ? "company.budget.limits.removed" : "company.budget.limits.saved"),
        action: {
          label: t("company.budget.limits.undo"),
          onPress: () =>
            void write(before).then(
              () => tell({ text: t("company.budget.limits.undone") }),
              failed,
            ),
        },
      });
      onDone?.();
    },
    onError: failed,
  });
}

/** That a limit is reached, with when work starts again; null while there is room. */
function useReachedWords() {
  const { t, i18n } = useTranslation();
  return ({ reachedAt, until }: WorkLimitStanding): string | null => {
    if (reachedAt === null) return null;
    return until !== null && until > Date.now()
      ? t("company.budget.limits.waitsUntil", { when: untilTime(until, Date.now(), i18n.language) })
      : t("company.budget.limits.waits");
  };
}

/** The form of one limit on use, as so many times what the scope's Bots use in an ordinary period. */
export function useUseLimit(
  { limits, state, scope }: { limits: WorkLimits; state: BudgetState; scope: BudgetScope },
  onDone?: () => void,
) {
  const { t } = useTranslation();
  const numbers = useNumbers();
  const reached = useReachedWords();
  const rule = limits.uses.find(({ botId, team }) => botId === scope.botId && team === scope.team);
  const teamBots = state.teams.find(({ lead }) => lead === scope.team)?.bots ?? [];
  const [period, setPeriod] = useState<LimitPeriod>(rule?.period ?? "day");
  const usual = usualUse(limits, scope, teamBots, period);
  const [typed, setTyped] = useState<number | null>(rule?.amount ?? null);
  const amount = typed ?? firstLimit(usual);
  const step = limitStep(usual);
  const save = useWriteLimit(onDone);
  const times = usualTimes(amount, usual);
  const put = (next: number | null) =>
    save.mutate({
      next: { of: "use", ...scope, amount: next, period },
      before: { of: "use", ...scope, amount: rule?.amount ?? null, period: rule?.period ?? "day" },
    });
  return {
    rule,
    period,
    setPeriod: (next: LimitPeriod) => {
      setPeriod(next);
      setTyped(next === rule?.period ? rule.amount : null);
    },
    /** The limit as a multiple of the ordinary use, and in tokens. */
    line:
      times === null
        ? t("company.budget.limits.noUsual")
        : t(
            period === "week"
              ? "company.budget.limits.timesWeek"
              : "company.budget.limits.timesDay",
            { times: numbers.count(times) },
          ),
    tokens: t("company.budget.limits.tokens", { amount: numbers.count(amount) }),
    used: rule
      ? t(
          rule.period === "week"
            ? "company.budget.limits.usedWeek"
            : "company.budget.limits.usedDay",
          { used: numbers.count(rule.used) },
        )
      : null,
    share: rule ? rule.used / (rule.amount + rule.extra) : null,
    reached: rule ? reached(rule) : null,
    canLower: amount - step >= 1,
    move: (by: 1 | -1) => setTyped(Math.max(1, amount + by * step)),
    ready: !save.isPending && (amount !== rule?.amount || period !== rule.period),
    saving: save.isPending,
    save: () => put(amount),
    remove: () => put(null),
  };
}

/** The form of the workspace's limit on starts without a person. */
export function useStartsLimit(limits: WorkLimits) {
  const { t } = useTranslation();
  const numbers = useNumbers();
  const reached = useReachedWords();
  const { starts } = limits;
  const [text, setText] = useState<string | null>(null);
  const save = useWriteLimit(() => setText(null));
  const shown = text ?? String(starts.amount ?? "");
  const digits = latinDigits(shown.trim());
  const typed = /^\d{1,9}$/.test(digits) && Number(digits) >= 1 ? Number(digits) : null;
  const put = (amount: number | null) =>
    save.mutate({
      next: { of: "starts", amount },
      before: { of: "starts", amount: starts.amount },
    });
  return {
    on: starts.amount !== null,
    used:
      starts.amount === null
        ? t("company.budget.limits.startsNoLimit", { used: numbers.count(starts.used) })
        : t("company.budget.limits.startsUsed", {
            used: numbers.count(starts.used),
            limit: numbers.count(starts.amount + starts.extra),
          }),
    share: starts.amount === null ? null : starts.used / (starts.amount + starts.extra),
    reached: reached(starts),
    text: shown,
    setText,
    error: typed === null ? t("company.budget.limits.invalid") : null,
    canLower: typed !== null && typed > STARTS_STEP,
    move: (by: 1 | -1) => setText(String(Math.max(1, (typed ?? 0) + by * STARTS_STEP))),
    ready: typed !== null && typed !== starts.amount && !save.isPending,
    saving: save.isPending,
    save: () => {
      if (typed !== null) put(typed);
    },
    /** On again it starts from the number that was typed last, or from a day's worth of the present. */
    turn: (on: boolean) => put(on ? (typed ?? Math.max(STARTS_STEP, starts.used * 2)) : null),
  };
}

export type ReachedLimit = WorkLimitStanding & {
  of: "starts" | LimitPeriod;
  botId: string | null;
  team: string | null;
};

const NONE: ReachedLimit[] = [];

/** The limits that make unattended work wait now, for whoever may allow more. */
export function useReachedLimits(): ReachedLimit[] {
  const { data } = useWorkLimits();
  if (!data) return NONE;
  return [
    { ...data.starts, of: "starts" as const, botId: null, team: null },
    ...data.uses.map((use) => ({ ...use, of: use.period })),
  ].filter(({ reachedAt }) => reachedAt !== null);
}

/** A reached limit in words, with the work that used most of it and the press that allows more. */
export function useReachedLimit(
  { of, botId, team, until, top }: ReachedLimit,
  { botName, teamName }: { botName: NameOfBot; teamName: (lead: string) => string },
) {
  const { t, i18n } = useTranslation();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const numbers = useNumbers();
  const allow = useMutation(
    orpc.budget.allowMore.mutationOptions({
      onSuccess: () => tell({ text: t("company.budget.limits.card.allowed") }),
      onError: () => tell({ tone: "error", text: t("company.budget.limits.saveFailed") }),
      onSettled: () => {
        void queryClient.invalidateQueries({ queryKey: orpc.budget.limits.key() });
        void queryClient.invalidateQueries({ queryKey: orpc.routines.key() });
      },
    }),
  );
  const title =
    of === "starts"
      ? t("company.budget.limits.card.starts")
      : botId !== null
        ? t("company.budget.limits.card.bot", { name: botName(botId) })
        : team !== null
          ? t("company.budget.limits.card.team", { name: teamName(team) })
          : t("company.budget.limits.card.company");
  const work = top
    ? (top.name ??
      t(
        top.kind === "card"
          ? "company.budget.limits.card.someCard"
          : "company.budget.limits.card.someRoutine",
        { bot: botName(top.botId) },
      ))
    : null;
  return {
    title,
    lines: [
      top && work
        ? of === "starts"
          ? t("company.budget.limits.card.topStarts", { work, count: top.used })
          : t("company.budget.limits.card.topUse", { work, tokens: numbers.count(top.used) })
        : null,
      until !== null && until > Date.now()
        ? t("company.budget.limits.card.until", {
            when: untilTime(until, Date.now(), i18n.language),
          })
        : t("company.budget.limits.card.waits"),
    ].filter((line) => line !== null),
    allowLabel: t(
      of === "week"
        ? "company.budget.limits.card.allowWeek"
        : "company.budget.limits.card.allowDay",
    ),
    allowing: allow.isPending,
    allow: () => allow.mutate({ of: of === "starts" ? "starts" : "use", botId, team }),
    /** The routine or card to open; null when the person may not. */
    opens: top?.id ? { kind: top.kind, botId: top.botId, id: top.id } : null,
  };
}
