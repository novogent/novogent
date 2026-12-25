import type { DecisionView } from "@novogent/api/schemas/company";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import {
  addDays,
  budgetStanding,
  COMPANY_SCOPE,
  dateFormat,
  dayKey,
  dayStart,
  goalsOnTrack,
  goalTrend,
  orgTree,
  runningReview,
  weekdayOf,
  type OrgBranch,
  type RosterRow,
} from "../index.ts";
import { useApi } from "./api.ts";
import { useMoney } from "./budget.ts";
import type { NameOfBot } from "./decisions.ts";
import { useCounts } from "./headcount.ts";
import type { usePlanRow } from "./plan.ts";

/** How a company looks: a palette hue, and a `#rrggbb` of the owner's own that replaces it. */
export interface CompanyLook {
  hue: number | null;
  colour: string | null;
}

/** How this company looks, as its server keeps it, its name and logo with it; null until read. */
export function useCompanyLook(): {
  name: string | null;
  hue: number;
  colour: string | null;
  logo: string | null;
} | null {
  const { orpc } = useApi();
  const appearance = useQuery({
    ...orpc.company.appearance.queryOptions(),
    meta: { ownErrorState: true },
  });
  return appearance.data ?? null;
}

/** The longest company name the server keeps (`companyNameSchema`). */
export const COMPANY_NAME_MAX = 80;

/** The company's name as its owner types it; saving an empty one takes the name away. */
export function useCompanyNameForm(saved: string) {
  const { orpc } = useApi();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState(saved);
  const save = useMutation(
    orpc.company.setName.mutationOptions({
      onSuccess: (look) => queryClient.setQueryData(orpc.company.appearance.queryKey(), look),
    }),
  );
  const next = draft.trim();
  return {
    draft,
    setDraft,
    changed: next !== saved,
    busy: save.isPending,
    failed: save.isError,
    save: () => {
      if (next !== saved) save.mutate({ name: next || null });
    },
  };
}

/** The company's colour, from the palette or its owner's own; `look` shows a choice while it saves. */
export function useCompanyColour() {
  const { orpc } = useApi();
  const queryClient = useQueryClient();
  const look = useCompanyLook();
  const save = useMutation(
    orpc.company.setAppearance.mutationOptions({
      onSuccess: (appearance) =>
        queryClient.setQueryData(orpc.company.appearance.queryKey(), appearance),
    }),
  );
  const shown = save.isPending ? save.variables : look;
  return {
    look: shown,
    failed: save.isError,
    pickHue: (hue: number) => {
      if (shown && (hue !== shown.hue || shown.colour !== null)) save.mutate({ hue, colour: null });
    },
    pickColour: (colour: string) => {
      if (shown) save.mutate({ hue: shown.hue, colour });
    },
  };
}

/** The company's logo; `look` shows a new one while it saves. */
export function useCompanyLogo() {
  const { orpc } = useApi();
  const queryClient = useQueryClient();
  const look = useCompanyLook();
  const save = useMutation(
    orpc.company.setLogo.mutationOptions({
      onSuccess: (appearance) =>
        queryClient.setQueryData(orpc.company.appearance.queryKey(), appearance),
    }),
  );
  return {
    look: look && save.isPending ? { ...look, logo: save.variables.logo } : look,
    busy: save.isPending,
    failed: save.isError,
    pick: (logo: string | null) => save.mutate({ logo }),
  };
}

/** Whether the server could give a Bot the company's tools, and bringing it in when it could not. */
export function useBotTools(botId: string, name: string) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const tools = useQuery({
    ...orpc.company.botTools.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
    retry: false,
    // Each answer is a Hermes process listing the profile's plugins; it changes only on a join.
    staleTime: 5 * 60_000,
  });
  const failed = () => tell({ tone: "error", text: t("company.botTools.failed", { name }) });
  const join = useMutation({
    mutationFn: () => client.company.joinBot({ botId }),
    onSuccess: (result) => {
      queryClient.setQueryData(orpc.company.botTools.queryKey({ input: { botId } }), result);
      if (result.on) tell({ text: t("company.botTools.turnedOn", { name }) });
      else failed();
    },
    onError: failed,
  });
  return { outside: tools.data?.failed ?? false, join: () => join.mutate(), busy: join.isPending };
}

/** The decisions that wait for a person, which the menu and the Company page count. */
export function usePendingDecisions() {
  const { orpc } = useApi();
  return useQuery({ ...orpc.company.waiting.queryOptions(), meta: { ownErrorState: true } });
}

/** The company's goals as the server keeps them, for the pages that only read them. */
export function useGoalsState() {
  const { orpc } = useApi();
  return useQuery({ ...orpc.goals.state.queryOptions(), meta: { ownErrorState: true } });
}

/** The Bot that spent the most this month; null while none spent anything. */
const topSpender = (bots: readonly { botId: string; spent: number }[] | undefined) =>
  bots?.reduce<{ botId: string; spent: number } | null>(
    (best, bot) => (bot.spent > (best?.spent ?? 0) ? bot : best),
    null,
  ) ?? null;

/** The month's spend, its budget and the decisions and goals the summary counts, from one place. */
export function useCompanySummary() {
  const { orpc } = useApi();
  const budget = useQuery({ ...orpc.budget.state.queryOptions(), meta: { ownErrorState: true } });
  const decisions = usePendingDecisions();
  const goals = useGoalsState();
  const standing = budget.data ? budgetStanding(budget.data, COMPANY_SCOPE) : null;
  const open = goals.data?.goals;
  return {
    budget,
    standing,
    rule: standing?.rule ?? null,
    pending: decisions.data?.decisions,
    open,
    /** What could not be read, so its figure is said to be unknown rather than on its way. */
    failed: {
      budget: budget.isError && !budget.data,
      decisions: decisions.isError && !decisions.data,
      goals: goals.isError && !goals.data,
    },
    rising: open?.filter((goal) => goalTrend(goal) === "up").length ?? 0,
    /** How many judged goals are on track; null while no goal has a state. */
    judged: open ? goalsOnTrack(open) : null,
    top: topSpender(budget.data?.bots),
  };
}

export type CompanyAreaPath =
  | "/company/decisions"
  | "/company/goals"
  | "/company/organization"
  | "/company/reports"
  | "/company/budget"
  | "/company/policy"
  | "/company/rules"
  | "/company/memory"
  | "/company/data"
  | "/company/views"
  | "/company/apps"
  | "/company/plan"
  | "/company/templates";

/** One of the company's pages, with one line of where it stands (undefined until it is read). */
export interface CompanyArea {
  id: string;
  to: CompanyAreaPath;
  title: string;
  line: string | undefined;
  /**
   * The wide frame's line where its cards above the pages already show the phone's: the week's
   * decisions, when goals were measured, whether a Bot stopped, the limit per decision.
   */
  wide?: { line: string | undefined };
  /** What waits for the person here, carried as the lime count. */
  waiting?: { count: number; label: string } | undefined;
  /** The Bot writing a review now, whose face leads the Reports tile in the wide frame. */
  writer?: { botId: string; hue: number } | undefined;
}

/** Monday 00:00 of this week in the reader's time, where "this week" starts. */
function weekStart(now: number): number {
  const today = dayKey(now);
  return dayStart(addDays(today, -((weekdayOf(today) + 6) % 7)));
}

/** How many Bots stand under a branch of the chart, at any depth. */
function botsUnder(branch: OrgBranch): number {
  return branch.reports.reduce(
    (sum, report) => sum + (report.member.kind === "bot" ? 1 : 0) + botsUnder(report),
    0,
  );
}

/** The member of the chart with the most Bots under them, and how many; null when none has any. */
function largestTeam(branches: readonly OrgBranch[]): { name: string; count: number } | null {
  let best: { name: string; count: number } | null = null;
  const visit = (branch: OrgBranch) => {
    const count = botsUnder(branch);
    if (count > (best?.count ?? 0)) best = { name: branch.member.name, count };
    branch.reports.forEach(visit);
  };
  branches.forEach(visit);
  return best;
}

/**
 * The company's pages in the order every client lists them, each with one line of where it stands.
 * `decisionLine` says a waiting decision in words and `plan` is the plan's own row.
 */
export function useCompanyAreas({
  rows,
  botName,
  decisionLine,
  plan,
}: {
  rows: readonly RosterRow[];
  botName: NameOfBot;
  decisionLine: (view: DecisionView) => string;
  plan: ReturnType<typeof usePlanRow>;
}): CompanyArea[] {
  const { t, i18n } = useTranslation();
  const { orpc } = useApi();
  const money = useMoney();
  const peopleFirst = useCounts(true);
  const quiet = { meta: { ownErrorState: true } };
  const pending = usePendingDecisions();
  // The count of the week's decisions comes with the page; one row is enough to read it.
  const settled = useQuery({
    ...orpc.company.decisions.queryOptions({
      input: { status: "settled", settledSince: weekStart(Date.now()), limit: 1 },
    }),
    ...quiet,
  });
  const goals = useGoalsState();
  const chart = useQuery({ ...orpc.organization.chart.queryOptions(), ...quiet });
  const reports = useQuery({
    ...orpc.reports.state.queryOptions({ input: { limit: 1 } }),
    ...quiet,
  });
  const budget = useQuery({ ...orpc.budget.state.queryOptions(), ...quiet });
  const policy = useQuery({ ...orpc.company.policy.queryOptions(), ...quiet });
  const views = useQuery({ ...orpc.views.list.queryOptions(), ...quiet });
  const apps = useQuery({ ...orpc.apps.list.queryOptions(), ...quiet });
  const rules = useQuery({ ...orpc.rules.list.queryOptions(), ...quiet });
  const data = useQuery({ ...orpc.data.list.queryOptions(), ...quiet });
  const stale = data.data?.filter((row) => row.stale).length ?? 0;

  const waiting = pending.data?.decisions;
  const decidedThisWeek = settled.data?.counts.settled;
  const goalList = goals.data?.goals;
  const judged = goalList ? goalsOnTrack(goalList) : null;
  const read = goalList?.find((goal) => goal.thisWeek && goal.target > 0);
  const measured = goalList?.reduce((at, goal) => Math.max(at, goal.thisWeek?.at ?? 0), 0) ?? 0;
  const weekday = dateFormat(i18n.resolvedLanguage ?? i18n.language, { weekday: "long" });
  const team = chart.data ? largestTeam(orgTree(chart.data.members)) : null;
  const latest = reports.data?.reports[0];
  const writing = runningReview(rows);
  // A paused team is no budget's doing.
  const stopped =
    budget.data?.bots.filter((bot) => bot.stoppedBy !== null && bot.stoppedBy !== "teamPause")
      .length ?? 0;
  const top = topSpender(budget.data?.bots);
  const topics = policy.data?.policy.closedList.filter((item) => item.on).length;
  /** The words for a read still on its way (none) or failed. */
  const without = (read: { isError: boolean }) =>
    read.isError ? t("company.summary.unread") : undefined;

  return [
    {
      id: "company-decisions",
      to: "/company/decisions",
      title: t("company.decisionsRow"),
      line: !waiting
        ? without(pending)
        : waiting[0]
          ? decisionLine(waiting[0])
          : t("company.decisionsRowNone"),
      wide: {
        line:
          decidedThisWeek === undefined
            ? without(settled)
            : decidedThisWeek === 0
              ? t("company.hub.decidedWeekNone")
              : t("company.hub.decidedWeek", { count: decidedThisWeek }),
      },
      waiting: waiting?.length
        ? {
            count: waiting.length,
            label: t("company.decisionsRowWaiting", { count: waiting.length }),
          }
        : undefined,
    },
    {
      id: "company-goals",
      to: "/company/goals",
      title: t("company.goalsRow"),
      line: !goalList
        ? without(goals)
        : goalList.length === 0
          ? t("company.goalsRowNone")
          : judged
            ? t("company.goalsRowOnTrack", { count: judged.judged, onTrack: judged.onTrack })
            : read?.thisWeek
              ? t("company.goalsRowProgress", {
                  title: read.title,
                  percent: Math.round((read.thisWeek.value / read.target) * 100),
                })
              : t("company.goalsRowCount", { count: goalList.length }),
      wide: {
        line: !goalList
          ? without(goals)
          : goalList.length === 0
            ? t("company.goalsRowNone")
            : measured > 0
              ? t("company.goalsMeasured", { when: weekday.format(measured) })
              : t("company.goalsNotMeasured"),
      },
    },
    {
      id: "company-organization",
      to: "/company/organization",
      title: t("company.organizationRow"),
      line: !peopleFirst
        ? without(chart)
        : team
          ? t("company.organizationRowTeam", {
              counts: peopleFirst,
              count: team.count,
              name: team.name,
            })
          : peopleFirst,
    },
    {
      id: "company-reports",
      to: "/company/reports",
      title: t("company.reportsRow"),
      line: writing
        ? t(`company.reportsRowWriting.${writing.review}`, { bot: writing.bot.name })
        : !reports.data
          ? without(reports)
          : latest
            ? t("company.reportsRowLatest", { title: latest.title })
            : t("company.reportsRowNone"),
      writer: writing ? { botId: writing.bot.id, hue: hueForBot(writing.bot) } : undefined,
    },
    {
      id: "company-budget",
      to: "/company/budget",
      title: t("company.budgetRow"),
      line: !budget.data
        ? without(budget)
        : stopped > 0
          ? t("company.budgetRowStopped", { count: stopped })
          : top
            ? t("company.budgetRowTop", {
                bot: botName(top.botId),
                spent: money(Math.round(top.spent * 100)),
              })
            : t("company.budgetRowSpent", { spent: money(Math.round(budget.data.spent * 100)) }),
      wide: {
        line: !budget.data
          ? without(budget)
          : stopped > 0
            ? t("company.budgetRowStopped", { count: stopped })
            : t("company.budgetRowCalm"),
      },
    },
    {
      id: "company-policy",
      to: "/company/policy",
      title: t("company.policy.title"),
      line:
        topics === undefined ? without(policy) : t("company.policyRowDetail", { count: topics }),
      wide: {
        line: policy.data
          ? t("company.policyLimit", { limit: money(policy.data.policy.spendLimitCents) })
          : without(policy),
      },
    },
    {
      id: "company-rules",
      to: "/company/rules",
      title: t("rules.title"),
      line: rules.data?.rules.length
        ? t("rules.count", { count: rules.data.rules.length })
        : t("rules.rowDetail"),
    },
    {
      id: "company-memory",
      to: "/company/memory",
      title: t("memory.company.row"),
      line: t("memory.company.rowDetail"),
    },
    {
      id: "company-data",
      to: "/company/data",
      title: t("data.title"),
      line:
        stale > 0
          ? t("data.countStale", { count: stale })
          : data.data?.length
            ? t("data.count", { count: data.data.length })
            : t("data.rowDetail"),
    },
    {
      id: "company-views",
      to: "/company/views",
      title: t("views.title"),
      line:
        views.data && views.data.length > 0
          ? t("views.count", { count: views.data.length })
          : t("views.rowDetail"),
    },
    {
      id: "company-apps",
      to: "/company/apps",
      title: t("apps.title"),
      line:
        apps.data && apps.data.length > 0
          ? t("apps.count", { count: apps.data.length })
          : t("apps.rowDetail"),
    },
    { id: "company-plan", to: plan.to, title: plan.title, line: plan.line },
  ];
}
