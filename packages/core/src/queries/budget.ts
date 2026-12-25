import type { Service } from "@novogent/api/schemas/accounts";
import type { Bot } from "@novogent/api/schemas/bots";
import type {
  BotSpend as BotSpent,
  BudgetMonth,
  BudgetScope,
  BudgetState,
  UsageHistory,
  UsageLine,
  UsageWindow,
} from "@novogent/api/schemas/budget";
import { latinDigits } from "@novogent/api/schemas/fold-text";
import { joinList, useTranslation } from "@novogent/i18n";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import {
  budgetStanding,
  centsFrom,
  COMPANY_SCOPE,
  dateFormat,
  dollarsText,
  planSummary,
  wallClock,
  type BudgetStanding,
} from "../index.ts";
import { useBackAt } from "./accounts-plan.ts";
import { useApi } from "./api.ts";
import { NAMELESS_BOT, useSayBot } from "./bot-name.ts";
import { homeOf } from "./bots-home.ts";
import { useServerDaysNote, useServerZone } from "./clock.ts";
import { useNamesOfBots, type NameOfBot } from "./decisions.ts";
import { useNumbers } from "./settings-numbers.ts";
import { useDayCause } from "./work-cost.ts";

/** US dollars in the person's language: cents shown, since Bots often spend less than a dollar. */
export function useMoney(): (cents: number) => string {
  const { i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? i18n.language;
  return useMemo(() => {
    const format = new Intl.NumberFormat(language, { style: "currency", currency: "USD" });
    return (cents: number) => format.format(cents / 100);
  }, [language]);
}

/** This month's spend and the company's monthly limit, null without one; null until they are known. */
export function useMonthSpend(): { spent: string; limit: string | null } | null {
  const { orpc } = useApi();
  const money = useMoney();
  const budget = useQuery({ ...orpc.budget.state.queryOptions(), meta: { ownErrorState: true } });
  if (!budget.data) return null;
  const rule = budget.data.rules.find((each) => each.botId === null);
  return {
    spent: money(Math.round(budget.data.spent * 100)),
    limit: rule ? money(rule.limitCents) : null,
  };
}

/** The spend a card in a reply shows: the company's this month, or that of the Bot it names. */
export function useBudgetCard(bot: string | null) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const budget = useQuery({ ...orpc.budget.state.queryOptions(), meta: { ownErrorState: true } });
  const bots = useQuery({
    ...orpc.bots.list.queryOptions(),
    enabled: bot !== null,
    meta: { ownErrorState: true },
  });
  const name = bot ? (bots.data?.find((each) => each.id === bot)?.name ?? NAMELESS_BOT) : null;
  return {
    pending: budget.isPending,
    month: useMonthName(budget.data?.month),
    label: name ? t("chat.widget.botBudget", { name }) : t("chat.widget.companyBudget"),
    standing: budget.data
      ? budgetStanding(budget.data, bot ? { botId: bot, team: null } : COMPANY_SCOPE)
      : null,
  };
}

/** The month a budget counts, `2026-12`, as its name in the reader's language. */
export function useMonthName(month: string | undefined, withYear = false): string | null {
  const { i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? i18n.language;
  return useMemo(() => {
    const [year, number] = (month ?? "").split("-").map(Number);
    if (!year || !number) return null;
    return dateFormat(language, {
      month: "long",
      year: withYear ? "numeric" : undefined,
      timeZone: "UTC",
    }).format(Date.UTC(year, number - 1, 15));
  }, [month, language, withYear]);
}

/**
 * How many days a budget's month has, and which of them `now` is on the clock of `zone`, the
 * server's, which counts the month: 0 outside the month.
 */
export function monthCalendar(
  month: string,
  now: number,
  zone: string,
): { days: number; today: number } {
  const [year = 0, number = 0] = month.split("-").map(Number);
  if (!year || !number) return { days: 0, today: 0 };
  const at = wallClock(now, zone);
  const inMonth = at.y === year && at.mo === number;
  return { days: new Date(Date.UTC(year, number, 0)).getUTCDate(), today: inMonth ? at.d : 0 };
}

/** Where the month's spend ends at the rate of its days so far; null before there is a rate. */
export function projectedCents(
  spentCents: number,
  month: string,
  now: number,
  zone: string,
): number | null {
  const { days, today } = monthCalendar(month, now, zone);
  if (!today || spentCents <= 0) return null;
  return Math.round((spentCents / today) * days);
}

/** A budget's share as the person's percent, "41%" or "%41". */
export function useSpentPercent(): (share: number) => string {
  const { t } = useTranslation();
  return (share) => t("company.budget.percent", { percent: Math.round(share * 100) });
}

/** Where the person's language writes the dollar and the percent sign: before the number or after. */
export function useSigns() {
  const { i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? i18n.language;
  return useMemo(() => {
    const place = (parts: Intl.NumberFormatPart[], type: Intl.NumberFormatPartTypes) => {
      const sign = parts.findIndex((part) => part.type === type);
      const number = parts.findIndex((part) => part.type === "integer");
      return { sign: parts[sign]?.value ?? "", first: sign >= 0 && sign < number };
    };
    return {
      money: place(
        new Intl.NumberFormat(language, { style: "currency", currency: "USD" }).formatToParts(1),
        "currency",
      ),
      percent: place(
        new Intl.NumberFormat(language, { style: "percent" }).formatToParts(0.8),
        "percentSign",
      ),
    };
  }, [language]);
}

/** The editor's title for a scope: the company's budget, a Bot's or a team's. */
export function useBudgetTitle(): (scope: BudgetScope, name: string) => string {
  const { t } = useTranslation();
  return (scope, name) =>
    scope.team !== null
      ? t("company.budget.sheet.teamTitle", { team: name })
      : scope.botId === null
        ? t("company.budget.sheet.companyTitle")
        : t("company.budget.sheet.botTitle", { bot: name });
}

/** What a budget of a scope counts and stops, for its editor. */
export function useBudgetExplain(): (scope: BudgetScope, name: string) => string {
  const { t } = useTranslation();
  return (scope, name) =>
    scope.team !== null
      ? t("company.budget.sheet.teamExplain", { team: name })
      : scope.botId === null
        ? t("company.budget.sheet.companyExplain")
        : t("company.budget.sheet.botExplain", { bot: name });
}

/**
 * The connected service by its id when it reports a plan a client can draw: the allowance that
 * measures the use a plan includes, which Hermes bills at nothing and no dollar budget counts.
 * `bot` is the Bot of `spend` on the roster.
 */
export function usePlanOfBot(
  spend: BotSpent | undefined,
  bot: Bot | undefined,
): (serviceId: string) => Service | null {
  const { orpc } = useApi();
  const user = spend?.unpriced.length ? bot : undefined;
  const available = !!user && (!user.machine || user.machine.state === "online");
  const accounts = useQuery({
    ...orpc.accounts.overview.queryOptions({ input: { home: user ? homeOf(user) : "primary" } }),
    enabled: available,
    staleTime: 60_000,
    meta: { ownErrorState: true },
  });
  return (serviceId) => {
    if (!available) return null;
    const service = accounts.data?.services.find((each) => each.id === serviceId);
    return service && (service.restingUntil || planSummary(service.plan, new Date()))
      ? service
      : null;
  };
}

/** A budget's limit and warning share before a change, which an undo puts back; null for none. */
type Before = { limitCents: number; warnPercent: number } | null;

/** The steps of the editor's buttons, in cents and in percent. */
export const AMOUNT_STEP_CENTS = 500;
export const WARN_STEP = 5;

/** Writes a budget, or removes it with `limitCents` null, and keeps the cached state current. */
function useWriteBudget(scope: BudgetScope) {
  const { client, orpc } = useApi();
  const queryClient = useQueryClient();
  return async (limitCents: number | null, warnPercent: number) => {
    const next = await client.budget.set({
      botId: scope.botId,
      team: scope.team,
      limitCents,
      warnPercent,
    });
    queryClient.setQueryData(orpc.budget.state.queryKey(), next);
    void queryClient.invalidateQueries({ queryKey: orpc.company.audit.key() });
  };
}

/**
 * The form of one budget: the monthly limit and the share at which everyone is told, both as
 * typed, what they mean for this month's spend, and saving, removing and undoing. With `stays` the
 * form says in place what it saved (`saved`); else a notice carries the undo and `onDone` closes it.
 */
export function useBudgetEditor({
  state,
  scope,
  stays,
  onDone,
}: {
  state: BudgetState;
  scope: BudgetScope;
  stays: boolean;
  onDone?: (() => void) | undefined;
}) {
  const { t } = useTranslation();
  const { tell } = useApi();
  const money = useMoney();
  const backAt = useBackAt();
  const write = useWriteBudget(scope);
  const standing = budgetStanding(state, scope);
  const rule = standing.rule;
  const [amount, setAmount] = useState(rule ? dollarsText(rule.limitCents) : "");
  const [warn, setWarn] = useState(String(rule?.warnPercent ?? 80));
  const [saved, setSaved] = useState<{ line: string; before: Before } | null>(null);

  const cents = centsFrom(amount);
  const typedWarn = latinDigits(warn.trim());
  const percent = /^\d{1,2}$/.test(typedWarn) ? Number(typedWarn) : null;
  const amountOk = cents !== null && cents >= 1;
  const warnOk = percent !== null && percent >= 1 && percent <= 99;
  const changed = cents !== (rule?.limitCents ?? null) || percent !== (rule?.warnPercent ?? null);
  const before: Before = rule
    ? { limitCents: rule.limitCents, warnPercent: rule.warnPercent }
    : null;
  const putBack = (was: Before) => write(was?.limitCents ?? null, was?.warnPercent ?? 80);
  const failed = () => tell({ tone: "error", text: t("company.budget.sheet.saveFailed") });

  const save = useMutation({
    mutationFn: (change: { limitCents: number | null; before: Before }) =>
      write(change.limitCents, percent ?? rule?.warnPercent ?? 80),
    onSuccess: (_, { limitCents, before: was }) => {
      const line =
        limitCents === null
          ? t("company.budget.sheet.removed")
          : t("company.budget.sheet.saved", { limit: money(limitCents) });
      if (limitCents === null) {
        setAmount("");
        setWarn("80");
      }
      if (stays) {
        setSaved({ line, before: was });
        return;
      }
      tell({
        text: line,
        action: {
          label: t("company.budget.sheet.undo"),
          onPress: () =>
            void putBack(was).then(() => tell({ text: t("company.budget.sheet.undone") }), failed),
        },
      });
      onDone?.();
    },
    onError: failed,
  });
  const undo = useMutation({
    mutationFn: putBack,
    onSuccess: (_, was) => {
      setSaved(null);
      setAmount(was ? dollarsText(was.limitCents) : "");
      setWarn(String(was?.warnPercent ?? 80));
    },
    onError: failed,
  });

  const edit = (next: () => void) => {
    setSaved(null);
    next();
  };
  const ready = amountOk && warnOk && changed && !save.isPending;

  const spend =
    scope.botId === null ? undefined : state.bots.find((bot) => bot.botId === scope.botId);
  const stopTeam = state.teams.find((each) => each.lead === spend?.stopTeam)?.name ?? "";
  const stoppedBy = spend?.stoppedBy ?? null;
  const stopped =
    stoppedBy === null
      ? null
      : stoppedBy === "company"
        ? t("company.budget.sheet.stoppedCompany")
        : stoppedBy === "team"
          ? t("company.budget.sheet.stoppedTeam", { team: stopTeam })
          : stoppedBy === "teamPause"
            ? t("company.budget.sheet.stoppedTeamPause", { team: stopTeam })
            : stoppedBy === "plan" && spend?.stopPlan
              ? t(
                  spend.stopPlan.resetsAt === null
                    ? "company.budget.sheet.stoppedPlan"
                    : "company.budget.sheet.stoppedPlanUntil",
                  {
                    service: spend.stopPlan.name,
                    left: spend.stopPlan.left,
                    keep: spend.stopPlan.keep,
                    time: backAt(new Date(spend.stopPlan.resetsAt ?? 0)),
                  },
                )
              : t("company.budget.sheet.stopped");

  const limit = amountOk ? cents : (rule?.limitCents ?? null);
  const share = limit ? standing.spentCents / limit : null;
  return {
    standing,
    rule,
    /** The Bot's spend when the budget is a Bot's. */
    spend,
    /** What stopped the Bot, in a sentence; null while it works. */
    stopped,
    spent: t("company.budget.sheet.spent", { spent: money(standing.spentCents) }),
    amount,
    setAmount: (text: string) => edit(() => setAmount(text)),
    amountError: amount.trim() && !amountOk ? t("company.budget.sheet.amountInvalid") : null,
    stepAmount: (delta: number) => {
      const next = (cents ?? rule?.limitCents ?? 0) + delta;
      if (next >= 1) edit(() => setAmount(dollarsText(next)));
    },
    /** Whether the limit can go down by a step. */
    canLower: (cents ?? 0) - AMOUNT_STEP_CENTS >= 1,
    warn,
    setWarn: (text: string) => edit(() => setWarn(text)),
    warnError: warnOk ? null : t("company.budget.sheet.warnInvalid"),
    warnPercent: percent ?? 80,
    stepWarn: (delta: number) =>
      edit(() => setWarn(String(Math.min(99, Math.max(1, (percent ?? 80) + delta))))),
    /** This month's spend against the limit as typed; null without one. */
    preview:
      share !== null && limit
        ? {
            share,
            warnPercent: warnOk ? percent : (rule?.warnPercent ?? 80),
            line: t(
              changed && amountOk
                ? "company.budget.sheet.previewNew"
                : "company.budget.sheet.preview",
              {
                spent: money(standing.spentCents),
                limit: money(limit),
                percent: Math.round(share * 100),
              },
            ),
          }
        : null,
    ready,
    busy: save.isPending,
    saving: save.isPending && save.variables.limitCents !== null,
    removing: save.isPending && save.variables.limitCents === null,
    save: () => {
      if (ready) save.mutate({ limitCents: cents, before });
    },
    remove: () => save.mutate({ limitCents: null, before }),
    /** What was saved, while the form says it in place. */
    saved: saved?.line ?? null,
    undo: () => {
      if (saved) undo.mutate(saved.before);
    },
    undoing: undo.isPending,
  };
}

/** Lets a Bot a budget stopped work again for the rest of the month. */
export function useResumeBot(botId: string, name: string) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => client.budget.resume({ botId }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: orpc.budget.state.key() });
      tell({ text: t("company.budget.resumed", { bot: name }) });
    },
    onError: () => tell({ tone: "error", text: t("company.budget.resumeFailed") }),
  });
}

/** One Bot's line: its spend this month against its own budget, and what the chart calls it. */
export interface BotBudgetLine {
  id: string;
  name: string;
  bot: Bot;
  standing: BudgetStanding;
  spend: BotSpent | undefined;
  title: string | null;
}

/**
 * The Bots deleted this month as one line: their spend still counts toward the company's, but
 * nothing about their budgets can change any more.
 */
export interface GoneBudgetLine {
  count: number;
  spentCents: number;
}

/** One team's line, named and marked by its lead in the organization chart. */
export interface TeamBudgetLine {
  lead: string;
  name: string;
  /** The lead's Bot when the lead is a Bot, whose face marks the team. */
  leadBot: { id: string; bot: Bot | null } | null;
  /** A person lead's picture; null for a Bot lead or a person without one. */
  picture: string | null;
  /** The names of the team's Bots besides its lead; the lead's alone when it has none under it. */
  members: string[];
  bots: number;
  standing: BudgetStanding;
}

/**
 * Every Bot Hermes lists, most spent first, those it lists no more as one line, and the teams.
 * `rows` is the shell's roster, which is cached, so names show before the list from Hermes arrives.
 */
export function useBudgetLines(
  state: BudgetMonth,
  rows: readonly { bot: Bot }[],
): { bots: BotBudgetLine[]; gone: GoneBudgetLine | null; teams: TeamBudgetLine[] } {
  const sayBot = useSayBot();
  const { orpc } = useApi();
  const listed = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  const chart = useQuery({
    ...orpc.organization.chart.queryOptions(),
    meta: { ownErrorState: true },
  });
  const known = listed.data ?? rows.map((row) => row.bot);
  const members = chart.data?.members ?? [];
  const titles = new Map(
    members.filter((member) => member.kind === "bot").map((member) => [member.ref, member.title]),
  );
  const bots = known
    .map((bot): BotBudgetLine => ({
      id: bot.id,
      name: bot.name,
      bot,
      standing: budgetStanding(state, { botId: bot.id, team: null }),
      spend: state.bots.find((each) => each.botId === bot.id),
      title: titles.get(bot.id) ?? null,
    }))
    .sort((a, b) => b.standing.spentCents - a.standing.spentCents || a.name.localeCompare(b.name));
  const unlisted = listed.data
    ? state.bots.filter((spend) => !known.some((bot) => bot.id === spend.botId))
    : [];
  const spentOf = (botId: string) => budgetStanding(state, { botId, team: null }).spentCents;
  const gone =
    unlisted.length === 0
      ? null
      : {
          count: unlisted.length,
          spentCents: unlisted.reduce((sum, { botId }) => sum + spentOf(botId), 0),
        };
  const nameOf = (id: string) => sayBot(bots.find((each) => each.id === id)?.name, id);
  const teams = state.teams.map((team): TeamBudgetLine => {
    const leadId = team.lead.startsWith("bot:") ? team.lead.slice(4) : null;
    const others = team.bots.filter((id) => id !== leadId);
    return {
      lead: team.lead,
      name: team.name,
      leadBot: leadId ? { id: leadId, bot: known.find((bot) => bot.id === leadId) ?? null } : null,
      picture: members.find((member) => member.key === team.lead)?.picture ?? null,
      members: (others.length > 0 ? others : team.bots).map(nameOf),
      bots: team.bots.length,
      standing: budgetStanding(state, { botId: null, team: team.lead }),
    };
  });
  return { bots, gone, teams };
}

/** What stops a Bot or brings it near its limit, in words, with the colour that marks it. */
export function useBudgetStatus(state: BudgetMonth) {
  const { t } = useTranslation();
  return (line: BotBudgetLine): { text: string; tone: "danger" | "warning" } | null => {
    const stoppedBy = line.spend?.stoppedBy ?? null;
    const team = state.teams.find((each) => each.lead === line.spend?.stopTeam)?.name ?? "";
    if (stoppedBy === "company")
      return { text: t("company.budget.stoppedCompany"), tone: "danger" };
    if (stoppedBy === "team")
      return { text: t("company.budget.stoppedTeam", { team }), tone: "danger" };
    if (stoppedBy === "teamPause")
      return { text: t("company.budget.stoppedTeamPause", { team }), tone: "warning" };
    if (stoppedBy === "bot") return { text: t("company.budget.stoppedBot"), tone: "danger" };
    if (stoppedBy === "plan")
      return {
        text: t("company.budget.stoppedPlan", { service: line.spend?.stopPlan?.name ?? "" }),
        tone: "danger",
      };
    if (line.standing.level === "near" && line.standing.rule)
      return {
        text: t("company.budget.near", { percent: line.standing.rule.warnPercent }),
        tone: "warning",
      };
    return null;
  };
}

/** What a page of this month's budgets says over them: how far a stop or a resume has reached. */
export function useBudgetNotes(state: BudgetState, botName: NameOfBot) {
  const { t, i18n } = useTranslation();
  const notes = state.delivery.flatMap(({ botId, action, status, workEnded }) => {
    const bot = botName(botId);
    const text =
      status === "applied"
        ? workEnded === false
          ? t("company.budget.interruptUnknown", { bot })
          : null
        : action === "stop"
          ? status === "pending"
            ? t("company.budget.stopPending", { bot })
            : t("company.budget.stopFailed", { bot })
          : status === "pending"
            ? t("company.budget.resumePending", { bot })
            : t("company.budget.resumeUnconfirmed", { bot });
    return text ? [{ botId, text }] : [];
  });
  return {
    /** Where the budgets are kept, once Bots work on more than one computer. */
    authority: state.pauseDelivery.total > 1 ? t("company.budget.authority") : null,
    /** The Bots whose spend could not be read now. */
    missing:
      state.missing.length > 0
        ? t("company.budget.missing", {
            bots: joinList(state.missing.map(botName), i18n.language),
          })
        : null,
    notes,
  };
}

/**
 * The company's month in words: what is left or was, where it ends at this pace, and what memory
 * and apps cost beside the Bots. A `closed` month says how it ended instead.
 */
export function useCompanyMonth(state: BudgetMonth, closed = false) {
  const { t } = useTranslation();
  const money = useMoney();
  const now = Date.now();
  const zone = useServerZone();
  const standing = budgetStanding(state, COMPANY_SCOPE);
  const rule = standing.rule;
  const { days, today } = monthCalendar(state.month, now, zone);
  const left = rule ? rule.limitCents - standing.spentCents : 0;
  const remaining = days - today;
  const stopped = state.bots.filter((bot) => bot.stoppedBy !== null).length;
  const projected = closed ? null : projectedCents(standing.spentCents, state.month, now, zone);
  return {
    standing,
    metered: (["memory", "apps"] as const).flatMap((of) =>
      state[`${of}Spent`] > 0
        ? [t(`company.budget.${of}Spent`, { amount: money(Math.round(state[`${of}Spent`] * 100)) })]
        : [],
    ),
    first: closed
      ? !rule
        ? t("company.budget.companyNoneThen")
        : left <= 0
          ? t("company.budget.reachedThen")
          : t("company.budget.notReached", { left: money(left) })
      : !rule
        ? t("company.budget.companyNone")
        : left <= 0
          ? t("company.budget.reached")
          : today === 0
            ? null
            : remaining === 0
              ? t("company.budget.leftToday", { left: money(left) })
              : t("company.budget.left", { count: remaining, left: money(left) }),
    pace: closed
      ? stopped === 0
        ? t("company.budget.stoppedNone")
        : t("company.budget.stoppedCount", { count: stopped })
      : projected !== null
        ? t("company.budget.pace", { projected: money(projected) })
        : null,
  };
}

/** One day of a spend chart: its cost in dollars, or null for a day still to come. */
export interface SpendDay {
  day: string;
  cost: number | null;
  today?: boolean;
  title: string;
}

/** What each day of the month has cost so far, against the company budget's daily share. */
export function useDailySpend(state: BudgetState) {
  const { t, i18n } = useTranslation();
  const { orpc } = useApi();
  const money = useMoney();
  const numbers = useNumbers();
  const monthName = useMonthName(state.month);
  const { days, today } = monthCalendar(state.month, Date.now(), useServerZone());
  // The window ends today, so 30 days reach the first of the month on any day but the 31st.
  const span: UsageWindow = today > 30 ? 90 : 30;
  const usage = useQuery({
    ...orpc.budget.usage.queryOptions({ input: { days: span } }),
    meta: { ownErrorState: true },
  });
  const rule = budgetStanding(state, COMPANY_SCOPE).rule;
  const costs = new Map((usage.data?.byDay ?? []).map((day) => [day.day, day.cost]));
  const short = dateFormat(i18n.resolvedLanguage ?? i18n.language, {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  const chart: SpendDay[] = Array.from({ length: days }, (_, index) => {
    const date = `${state.month}-${String(index + 1).padStart(2, "0")}`;
    const cost = usage.data && (today === 0 || index + 1 <= today) ? (costs.get(date) ?? 0) : null;
    return {
      day: date,
      cost,
      today: index + 1 === today,
      title: t("company.budget.dayTitle", {
        day: numbers.day(date),
        cost: money(Math.round((cost ?? 0) * 100)),
      }),
    };
  });
  const spentDays = chart.filter((day) => day.cost !== null);
  const total = spentDays.reduce((sum, day) => sum + (day.cost ?? 0), 0);
  const peak = spentDays.reduce<SpendDay | null>(
    (best, day) => ((day.cost ?? 0) > (best?.cost ?? 0) ? day : best),
    null,
  );
  const cause = useDayCause(span, peak?.day ?? null, useNamesOfBots(undefined), state.canEdit);
  const pace = rule && days > 0 ? rule.limitCents / 100 / days : null;
  const peakWords = peak
    ? { day: numbers.day(peak.day), peak: money(Math.round((peak.cost ?? 0) * 100)) }
    : null;
  return {
    pending: usage.isPending,
    days: chart,
    pace,
    paceLine: pace
      ? t("company.budget.legendPace", { share: money(Math.round(pace * 100)) })
      : null,
    /** The cost of a bar as high as the chart. */
    top: Math.max(peak?.cost ?? 0, pace ?? 0) * 1.1,
    ticks: [1, 7, 14, 21, 28]
      .filter((day) => day <= days)
      .map((day) => ({
        at: day - 1,
        label: day === 1 ? short.format(Date.parse(`${state.month}-01T12:00:00Z`)) : String(day),
      })),
    /** The average, the highest day and the work that made most of it; null while it loads. */
    line: usage.isError
      ? t("company.budget.dailyError")
      : usage.isPending
        ? null
        : peakWords && spentDays.length > 0
          ? [
              t("company.budget.dailyLine", {
                average: money(Math.round((total / spentDays.length) * 100)),
                ...peakWords,
              }),
              cause,
            ]
              .filter(Boolean)
              .join(" · ")
          : t("company.budget.sheet.noSpend"),
    label:
      peakWords && monthName
        ? t("company.budget.chartLabel", {
            month: monthName,
            total: money(Math.round(total * 100)),
            count: spentDays.length,
            ...peakWords,
          })
        : t("company.budget.chartEmpty", { month: monthName ?? state.month }),
  };
}

/** The company's usage over the last `days`; the window before it stays while the next one loads. */
export function useUsage(days: UsageWindow) {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.budget.usage.queryOptions({ input: { days } }),
    placeholderData: keepPreviousData,
    meta: { ownErrorState: true },
  });
}

/** One row of a usage list: what used the models, its tokens and its cost, in words. */
export interface UsageRow {
  key: string;
  title: string;
  subtitle: string;
  detail: string;
}

/** A usage window in words: the total, its rows per service, model and Bot, and what it leaves out. */
export function useUsageWords(usage: UsageHistory, botName: NameOfBot) {
  const { t, i18n } = useTranslation();
  const numbers = useNumbers();
  const tokens = (line: UsageLine) =>
    t("company.usage.tokens", {
      input: numbers.count(line.tokens.input),
      output: numbers.count(line.tokens.output),
      calls: numbers.count(line.calls),
    });
  const row = (key: string, title: string, line: UsageLine, under?: string): UsageRow => ({
    key,
    title,
    subtitle: under ? [under, tokens(line)].join(" · ") : tokens(line),
    detail: numbers.cost(line.cost),
  });
  const services = new Map(usage.byService.map((each) => [each.service, each.name]));
  return {
    used:
      usage.total.calls > 0 ||
      usage.total.tokens.input + usage.total.tokens.output > 0 ||
      usage.tools !== undefined,
    total: { cost: numbers.cost(usage.total.cost), tokens: tokens(usage.total) },
    services: usage.byService.map((each) =>
      row(each.service || "none", each.name || t("company.usage.unknownService"), each),
    ),
    models: usage.byModel.map((each) =>
      row(
        `${each.service}/${each.model}`,
        each.model || t("company.usage.unknownModel"),
        each,
        services.get(each.service) || t("company.usage.unknownService"),
      ),
    ),
    bots: usage.byBot.map((each) => row(each.botId, botName(each.botId), each)),
    /** The memory service's and the apps' own model calls, which no Bot makes. */
    others: [
      ...(["memory", "apps"] as const).flatMap((of) =>
        usage[of].calls > 0 ? [row(of, t(`company.usage.${of}`), usage[of])] : [],
      ),
      ...(usage.tools
        ? [
            {
              key: "tools",
              title: t("company.usage.tools"),
              subtitle: t("company.usage.toolCalls", { count: usage.tools.calls }),
              detail: numbers.cost(usage.tools.cost),
            },
          ]
        : []),
    ],
    missing:
      usage.missing.length > 0
        ? t("company.usage.missing", {
            bots: joinList(usage.missing.map(botName), i18n.language),
          })
        : null,
  };
}

/** The cost of each day of a usage window for its chart, with the day it peaked in words. */
export function useUsageDays(usage: UsageHistory) {
  const { t } = useTranslation();
  const serverDays = useServerDaysNote();
  const numbers = useNumbers();
  const peak = usage.byDay.reduce(
    (best, day) => (day.cost > (best?.cost ?? 0) ? day : best),
    usage.byDay[0],
  );
  const top = peak?.cost ?? 0;
  const last = usage.byDay.length - 1;
  return {
    caption: [t("company.usage.chart"), serverDays].filter(Boolean).join(" · "),
    label:
      peak && top > 0
        ? t("company.usage.chartLabel", {
            count: usage.days,
            day: numbers.day(peak.day),
            cost: numbers.cost(top),
          })
        : t("company.usage.chartEmpty", { count: usage.days }),
    top,
    days: usage.byDay.map((day, index): SpendDay => ({
      day: day.day,
      cost: day.cost,
      today: index === last,
      title: `${numbers.day(day.day)} · ${numbers.cost(day.cost)}`,
    })),
    ticks:
      last > 0
        ? [
            { at: 0, label: numbers.day(usage.byDay[0]?.day ?? "") },
            { at: last, label: numbers.day(usage.byDay[last]?.day ?? "") },
          ]
        : [],
  };
}
