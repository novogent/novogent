import { orgTree, runningReview, type OrgBranch } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  Blocks,
  Brain,
  ChevronRight,
  ClipboardList,
  FileText,
  LayoutTemplate,
  Network,
  NotebookPen,
  Scale,
  ScrollText,
  Target,
  Wallet,
} from "lucide-react";
import type { ReactNode } from "react";

import { BotFace } from "@/components/bot-face";
import { useMoney } from "@/components/company/budget";
import { usePlanRow } from "@/components/company/company-plan";
import { useDecisionWords } from "@/components/company/decisions";
import { useCounts } from "@/components/company/headcount";
import { Section } from "@/components/page";
import { LinkRow, ListGroup, Tile } from "@/components/settings/list";
import { CountPill } from "@/components/shell/chats-badge";
import { useShell } from "@/components/shell/shell-context";
import { useBotNames } from "@/lib/use-bot-names";
import { orpc } from "@/utils/orpc";

type AreaTo =
  | "/company/decisions"
  | "/company/goals"
  | "/company/organization"
  | "/company/reports"
  | "/company/budget"
  | "/company/policy"
  | "/company/rules"
  | "/company/memory"
  | "/company/views"
  | "/company/apps"
  | "/company/plan"
  | "/company/templates";

/** One of the company's pages, with one line of where it stands (undefined until it is read). */
interface CompanyArea {
  id: string;
  to: AreaTo;
  icon: ReactNode;
  title: string;
  line: ReactNode | undefined;
  /**
   * The wide frame's line where its cards above the pages already show the phone's: the week's
   * decisions, when goals were measured, whether a Bot stopped, the limit per decision.
   */
  wide?: { line: ReactNode | undefined };
  /** What waits for the person here, carried as the lime count. */
  waiting?: { count: number; label: string };
  /** The Bot writing a review now, whose face leads the Reports tile in the wide frame. */
  writer?: { botId: string; hue: number };
}

/** Monday 00:00 of this week in the reader's time, where "this week" starts. */
function weekStart(now: number): number {
  const day = new Date(now);
  day.setHours(0, 0, 0, 0);
  day.setDate(day.getDate() - ((day.getDay() + 6) % 7));
  return day.getTime();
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
 * The company's pages in the order both frames list them, each with one line of where it stands:
 * the phone's list under the month's summary and the wide frame's tiles under its cards.
 */
function useCompanyAreas(): CompanyArea[] {
  const { t, i18n } = useTranslation();
  const money = useMoney();
  const words = useDecisionWords();
  const botName = useBotNames();
  const peopleFirst = useCounts(true);
  const { roster } = useShell();
  const pending = useQuery({
    ...orpc.company.waiting.queryOptions(),
    meta: { ownErrorState: true },
  });
  const since = weekStart(Date.now());
  // The count of the week's decisions comes with the page; one row is enough to read it.
  const settled = useQuery({
    ...orpc.company.decisions.queryOptions({
      input: { status: "settled", settledSince: since, limit: 1 },
    }),
    meta: { ownErrorState: true },
  });
  const goals = useQuery({ ...orpc.goals.state.queryOptions(), meta: { ownErrorState: true } });
  const chart = useQuery({
    ...orpc.organization.chart.queryOptions(),
    meta: { ownErrorState: true },
  });
  const reports = useQuery({
    ...orpc.reports.state.queryOptions({ input: { limit: 1 } }),
    meta: { ownErrorState: true },
  });
  const budget = useQuery({ ...orpc.budget.state.queryOptions(), meta: { ownErrorState: true } });
  const policy = useQuery({ ...orpc.company.policy.queryOptions(), meta: { ownErrorState: true } });
  const views = useQuery({ ...orpc.views.list.queryOptions(), meta: { ownErrorState: true } });
  const apps = useQuery({ ...orpc.apps.list.queryOptions(), meta: { ownErrorState: true } });
  const rules = useQuery({ ...orpc.rules.list.queryOptions(), meta: { ownErrorState: true } });
  const plan = usePlanRow();

  const waiting = pending.data?.decisions;
  const decidedThisWeek = settled.data?.counts.settled;
  const goalList = goals.data?.goals;
  const read = goalList?.find((goal) => goal.thisWeek && goal.target > 0);
  const measured = goalList?.reduce((at, goal) => Math.max(at, goal.thisWeek?.at ?? 0), 0) ?? 0;
  const weekday = new Intl.DateTimeFormat(i18n.resolvedLanguage ?? i18n.language, {
    weekday: "long",
  });
  const team = chart.data ? largestTeam(orgTree(chart.data.members)) : null;
  const latest = reports.data?.reports[0];
  const writing = runningReview(roster.rows);
  const stopped = budget.data?.bots.filter((bot) => bot.stoppedBy !== null).length ?? 0;
  const top = budget.data?.bots.reduce<{ botId: string; spent: number } | null>(
    (best, bot) => (bot.spent > (best?.spent ?? 0) ? bot : best),
    null,
  );
  const topics = policy.data?.policy.closedList.filter((item) => item.on).length;

  return [
    {
      id: "company-decisions",
      to: "/company/decisions",
      icon: <Scale />,
      title: t("company.decisionsRow"),
      line: !waiting
        ? undefined
        : waiting[0]
          ? [words.title(waiting[0]), words.amount(waiting[0])].filter(Boolean).join(" · ")
          : t("company.decisionsRowNone"),
      wide: {
        line:
          decidedThisWeek === undefined
            ? undefined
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
      icon: <Target />,
      title: t("company.goalsRow"),
      line: !goalList
        ? undefined
        : goalList.length === 0
          ? t("company.goalsRowNone")
          : read?.thisWeek
            ? t("company.goalsRowProgress", {
                title: read.title,
                percent: Math.round((read.thisWeek.value / read.target) * 100),
              })
            : t("company.goalsRowCount", { count: goalList.length }),
      wide: {
        line: !goalList
          ? undefined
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
      icon: <Network />,
      title: t("company.organizationRow"),
      line: !peopleFirst
        ? undefined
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
      icon: <FileText />,
      title: t("company.reportsRow"),
      line: writing ? (
        <span className="text-shimmer">
          {t(`company.reportsRowWriting.${writing.review}`, { bot: writing.bot.name })}
        </span>
      ) : !reports.data ? undefined : latest ? (
        t("company.reportsRowLatest", { title: latest.title })
      ) : (
        t("company.reportsRowNone")
      ),
      writer: writing ? { botId: writing.bot.id, hue: hueForBot(writing.bot) } : undefined,
    },
    {
      id: "company-budget",
      to: "/company/budget",
      icon: <Wallet />,
      title: t("company.budgetRow"),
      line: !budget.data
        ? undefined
        : stopped > 0
          ? t("company.budgetRowStopped", { count: stopped })
          : top && top.spent > 0
            ? t("company.budgetRowTop", {
                bot: botName(top.botId),
                spent: money(Math.round(top.spent * 100)),
              })
            : t("company.budgetRowSpent", { spent: money(Math.round(budget.data.spent * 100)) }),
      wide: {
        line: !budget.data
          ? undefined
          : stopped > 0
            ? t("company.budgetRowStopped", { count: stopped })
            : t("company.budgetRowCalm"),
      },
    },
    {
      id: "company-policy",
      to: "/company/policy",
      icon: <ScrollText />,
      title: t("company.policy.title"),
      line: topics === undefined ? undefined : t("company.policyRowDetail", { count: topics }),
      wide: {
        line: policy.data
          ? t("company.policyLimit", { limit: money(policy.data.policy.spendLimitCents) })
          : undefined,
      },
    },
    {
      id: "company-rules",
      to: "/company/rules",
      icon: <NotebookPen />,
      title: t("rules.title"),
      line: rules.data?.rules.length
        ? t("rules.count", { count: rules.data.rules.length })
        : t("rules.rowDetail"),
    },
    {
      id: "company-memory",
      to: "/company/memory",
      icon: <Brain />,
      title: t("memory.company.row"),
      line: t("memory.company.rowDetail"),
    },
    {
      id: "company-views",
      to: "/company/views",
      icon: <LayoutTemplate />,
      title: t("views.title"),
      line:
        views.data && views.data.length > 0
          ? t("views.count", { count: views.data.length })
          : t("views.rowDetail"),
    },
    {
      id: "company-apps",
      to: "/company/apps",
      icon: <Blocks />,
      title: t("apps.title"),
      line:
        apps.data && apps.data.length > 0
          ? t("apps.count", { count: apps.data.length })
          : t("apps.rowDetail"),
    },
    {
      id: "company-plan",
      to: plan.to,
      icon: <ClipboardList />,
      title: plan.title,
      line: plan.line,
    },
  ];
}

/** The company's pages on a phone, each a row with one line of where it stands. */
export function CompanyPages() {
  const { t } = useTranslation();
  const areas = useCompanyAreas();
  return (
    <ListGroup title={t("company.hub.manage")} size="lg">
      {areas.map((area) => (
        <LinkRow
          key={area.id}
          to={area.to}
          id={area.id}
          icon={<Tile>{area.icon}</Tile>}
          title={area.title}
          subtitle={area.line}
          trailing={
            area.waiting ? (
              <>
                <CountPill
                  count={area.waiting.count}
                  className="h-5.5 min-w-5.5 px-1.75 font-medium"
                />
                <span className="sr-only">{area.waiting.label}</span>
              </>
            ) : null
          }
        />
      ))}
    </ListGroup>
  );
}

/**
 * Manage the company, in the wide frame: every page as a tile of one shape, three to a row at full
 * width, each with where it stands and the lime count of what waits there.
 */
export function CompanyAreaTiles() {
  const { t } = useTranslation();
  const areas = useCompanyAreas();
  return (
    <Section id="company-areas" title={t("company.hub.manage")}>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(18.75rem,1fr))] gap-2.5">
        {areas.map((area) => {
          const line = area.wide ? area.wide.line : area.line;
          return (
            <li key={area.id} className="min-w-0">
              <Link
                id={area.id}
                to={area.to}
                className="pressable flex min-h-19 items-center gap-3 card px-3.5 py-3 hover:bg-elevated-hover"
              >
                {area.writer ? (
                  <BotFace
                    botId={area.writer.botId}
                    hue={area.writer.hue}
                    size={40}
                    state="working"
                  />
                ) : (
                  <span
                    aria-hidden
                    className="grid size-10 flex-none place-items-center rounded-lg bg-fill-1 [&_svg]:size-5"
                  >
                    {area.icon}
                  </span>
                )}
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate font-heading text-body compact:text-title">
                    {area.title}
                  </span>
                  {line === undefined ? (
                    <span
                      aria-hidden
                      className="my-0.5 h-3.5 w-3/5 animate-pulse rounded bg-fill-2"
                    />
                  ) : (
                    <span className="truncate text-footnote text-ink-2 compact:text-subhead">
                      {line}
                    </span>
                  )}
                </span>
                {area.waiting ? (
                  <>
                    <CountPill
                      count={area.waiting.count}
                      className="h-5.5 min-w-5.5 px-1.75 font-medium"
                    />
                    <span className="sr-only">{area.waiting.label}</span>
                  </>
                ) : null}
                <span
                  aria-hidden
                  className="grid size-8 flex-none place-items-center rounded-full bg-fill-1"
                >
                  <ChevronRight className="size-4 rtl:-scale-x-100" strokeWidth={1.8} />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
