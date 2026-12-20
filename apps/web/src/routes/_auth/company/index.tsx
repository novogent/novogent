import { orgTree, runningReview } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  Blocks,
  Brain,
  ClipboardList,
  FileText,
  LayoutTemplate,
  Network,
  Scale,
  ScrollText,
  Target,
  Wallet,
} from "lucide-react";

import { useCompanyName } from "@/components/company/appearance";
import { useMoney } from "@/components/company/budget";
import { HubCards } from "@/components/company/cards";
import { usePlanRow } from "@/components/company/company-plan";
import { useDecisionWords } from "@/components/company/decisions";
import { useCounts } from "@/components/company/headcount";
import {
  HubAreas,
  HubAside,
  HubGoing,
  HubNow,
  HubWaiting,
  largestTeam,
  useHubBoard,
} from "@/components/company/hub";
import { CompanyFigures, CompanySummary } from "@/components/company/summary";
import { Page } from "@/components/page";
import { LinkRow, ListGroup, Tile } from "@/components/settings/list";
import { CountPill } from "@/components/shell/chats-badge";
import { useWide } from "@/components/shell/browser";
import { useShell } from "@/components/shell/shell-context";
import { useBotNames } from "@/lib/use-bot-names";
import { orpc } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/company/")({
  component: CompanyScreen,
});

/**
 * The Company section opens on the Hub (ADR-024): the month at a glance (spend, decisions waiting,
 * open goals), each company screen with where it stands, then the cards Bots raised for the person,
 * what waits for them, what the Bots do now and how the goals are going. The wide frame lays the
 * screens out as cards beside what happens now and lately.
 */
function CompanyScreen() {
  const { t, i18n } = useTranslation();
  const wide = useWide();
  const board = useHubBoard();
  const name = useCompanyName();
  const headcount = useCounts();
  const counts = headcount && name ? t("company.named", { name, counts: headcount }) : headcount;
  const today = new Date();
  const language = i18n.resolvedLanguage ?? i18n.language;
  const dated = counts
    ? t("company.dated", {
        counts,
        weekday: new Intl.DateTimeFormat(language, { weekday: "long" }).format(today),
        date: new Intl.DateTimeFormat(language, { day: "numeric", month: "long" }).format(today),
      })
    : undefined;

  if (wide)
    return (
      <Page title={t("company.title")} intro={dated} width="wide">
        <div className="space-y-3">
          <CompanyFigures board={board} />
          <div className="grid grid-cols-[minmax(0,1fr)_19.75rem] items-stretch gap-3.5">
            <HubAreas />
            <HubAside board={board} />
          </div>
        </div>
        <HubCards />
        <HubWaiting board={board} />
      </Page>
    );

  return (
    <Page title={t("company.title")} intro={counts ?? undefined}>
      <CompanySummary />
      <CompanyPages />
      <HubCards hideWhenQuiet />
      <HubWaiting board={board} hideWhenQuiet />
      <HubNow board={board} />
      <HubGoing />
    </Page>
  );
}

/** The company's screens on a phone, each with one line of where it stands. */
function CompanyPages() {
  const { t } = useTranslation();
  const money = useMoney();
  const words = useDecisionWords();
  const botName = useBotNames();
  const peopleFirst = useCounts(true);
  const { roster } = useShell();
  const waiting = useQuery({
    ...orpc.company.decisions.queryOptions({ input: { status: "pending", limit: 100 } }),
    meta: { ownErrorState: true },
  });
  const pending = waiting.data?.decisions;
  const count = pending?.length;
  const goals = useQuery({ ...orpc.goals.state.queryOptions(), meta: { ownErrorState: true } });
  const goalList = goals.data?.goals;
  const read = goalList?.find((goal) => goal.thisWeek && goal.target > 0);
  const chart = useQuery({
    ...orpc.organization.chart.queryOptions(),
    meta: { ownErrorState: true },
  });
  const team = chart.data ? largestTeam(orgTree(chart.data.members)) : null;
  const reports = useQuery({
    ...orpc.reports.state.queryOptions({ input: { limit: 1 } }),
    meta: { ownErrorState: true },
  });
  const latest = reports.data?.reports[0];
  const writing = runningReview(roster.rows);
  const budget = useQuery({ ...orpc.budget.state.queryOptions(), meta: { ownErrorState: true } });
  const stopped = budget.data?.bots.filter((bot) => bot.stoppedBy !== null).length ?? 0;
  const top = budget.data?.bots.reduce<{ botId: string; spent: number } | null>(
    (best, bot) => (bot.spent > (best?.spent ?? 0) ? bot : best),
    null,
  );
  const policy = useQuery({ ...orpc.company.policy.queryOptions(), meta: { ownErrorState: true } });
  const views = useQuery({ ...orpc.views.list.queryOptions(), meta: { ownErrorState: true } });
  const apps = useQuery({ ...orpc.apps.list.queryOptions(), meta: { ownErrorState: true } });
  const topics = policy.data?.policy.closedList.filter((item) => item.on).length;
  const plan = usePlanRow();

  return (
    <ListGroup title={t("company.hub.manage")} size="lg">
      <LinkRow
        to="/company/decisions"
        id="company-decisions"
        icon={
          <Tile>
            <Scale />
          </Tile>
        }
        title={t("company.decisionsRow")}
        subtitle={
          !pending
            ? undefined
            : pending[0]
              ? [words.title(pending[0]), words.amount(pending[0])].filter(Boolean).join(" · ")
              : t("company.decisionsRowNone")
        }
        trailing={
          count ? (
            <>
              <CountPill count={count} className="h-5.5 min-w-5.5 px-1.75 font-medium" />
              <span className="sr-only">{t("company.decisionsRowWaiting", { count })}</span>
            </>
          ) : null
        }
      />
      <LinkRow
        to="/company/goals"
        id="company-goals"
        icon={
          <Tile>
            <Target />
          </Tile>
        }
        title={t("company.goalsRow")}
        subtitle={
          !goalList
            ? undefined
            : goalList.length === 0
              ? t("company.goalsRowNone")
              : read?.thisWeek
                ? t("company.goalsRowProgress", {
                    title: read.title,
                    percent: Math.round((read.thisWeek.value / read.target) * 100),
                  })
                : t("company.goalsRowCount", { count: goalList.length })
        }
      />
      <LinkRow
        to="/company/organization"
        id="company-organization"
        icon={
          <Tile>
            <Network />
          </Tile>
        }
        title={t("company.organizationRow")}
        subtitle={
          !peopleFirst
            ? undefined
            : team
              ? t("company.organizationRowTeam", {
                  counts: peopleFirst,
                  count: team.count,
                  name: team.name,
                })
              : peopleFirst
        }
      />
      <LinkRow
        to="/company/reports"
        id="company-reports"
        icon={
          <Tile>
            <FileText />
          </Tile>
        }
        title={t("company.reportsRow")}
        subtitle={
          writing ? (
            <span className="text-shimmer">
              {t(`company.reportsRowWriting.${writing.review}`, { bot: writing.bot.name })}
            </span>
          ) : !reports.data ? undefined : latest ? (
            t("company.reportsRowLatest", { title: latest.title })
          ) : (
            t("company.reportsRowNone")
          )
        }
      />
      <LinkRow
        to="/company/budget"
        id="company-budget"
        icon={
          <Tile>
            <Wallet />
          </Tile>
        }
        title={t("company.budgetRow")}
        subtitle={
          !budget.data
            ? undefined
            : stopped > 0
              ? t("company.budgetRowStopped", { count: stopped })
              : top && top.spent > 0
                ? t("company.budgetRowTop", {
                    bot: botName(top.botId),
                    spent: money(Math.round(top.spent * 100)),
                  })
                : t("company.budgetRowSpent", { spent: money(Math.round(budget.data.spent * 100)) })
        }
      />
      <LinkRow
        to="/company/policy"
        id="company-policy"
        icon={
          <Tile>
            <ScrollText />
          </Tile>
        }
        title={t("company.policy.title")}
        subtitle={
          topics === undefined ? undefined : t("company.policyRowDetail", { count: topics })
        }
      />
      <LinkRow
        to="/company/memory"
        id="company-memory"
        icon={
          <Tile>
            <Brain />
          </Tile>
        }
        title={t("memory.company.row")}
        subtitle={t("memory.company.rowDetail")}
      />
      <LinkRow
        to="/company/views"
        id="company-views"
        icon={
          <Tile>
            <LayoutTemplate />
          </Tile>
        }
        title={t("views.title")}
        subtitle={
          views.data && views.data.length > 0
            ? t("views.count", { count: views.data.length })
            : t("views.rowDetail")
        }
      />
      <LinkRow
        to="/company/apps"
        id="company-apps"
        icon={
          <Tile>
            <Blocks />
          </Tile>
        }
        title={t("apps.title")}
        subtitle={
          apps.data && apps.data.length > 0
            ? t("apps.count", { count: apps.data.length })
            : t("apps.rowDetail")
        }
      />
      <LinkRow
        to={plan.to}
        id="company-plan"
        icon={
          <Tile>
            <ClipboardList />
          </Tile>
        }
        title={plan.title}
        subtitle={plan.line}
      />
    </ListGroup>
  );
}
