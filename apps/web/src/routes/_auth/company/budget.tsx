import type { Bot } from "@novogent/api/schemas/bots";
import type { BotSpend, BudgetMonth, BudgetState } from "@novogent/api/schemas/budget";
import { budgetStanding, COMPANY_SCOPE, dateFormat, type BudgetStanding } from "@novogent/core";
import { joinList, useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button, iconButtonVariants } from "@novogent/ui/components/button";
import { FilterPills } from "@novogent/ui/components/filter-pills";
import { Segmented } from "@novogent/ui/components/segmented";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { BarChart3, Building2 } from "lucide-react";
import { useState, type ReactNode } from "react";

import { BotFace } from "@/components/bot-face";
import {
  BudgetEditor,
  BudgetMeter,
  BudgetSheet,
  monthCalendar,
  NoBudgetMeter,
  projectedCents,
  ResumeButton,
  SpendBars,
  SpendRing,
  spendCardClass,
  useMoney,
  useMonthName,
  type BudgetSubject,
  type SpendDay,
} from "@/components/company/budget";
import { PauseAllButton, PausedNotice } from "@/components/company/pause";
import { UnpricedUse } from "@/components/company/plan-use";
import { Page } from "@/components/page";
import { PersonMark } from "@/components/person-mark";
import { useWide } from "@/components/shell/browser";
import { useShell } from "@/components/shell/shell-context";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";
import { useServerDaysNote, useServerZone } from "@novogent/core/queries";
import { useBotNames } from "@/lib/use-bot-names";
import { useNumbers } from "@/lib/use-numbers";
import { orpc } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/company/budget")({
  component: BudgetScreen,
});

/** One Bot's line: its spend this month against its own budget, and what the chart calls it. */
interface BotLine {
  id: string;
  name: string;
  bot: Bot | null;
  standing: BudgetStanding;
  spend: BotSpend | undefined;
  title: string | null;
}

/** One team's line, named and marked by its lead in the organization chart. */
interface TeamLine {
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

/** Whose budget is open: the company's, a Bot's by id or a team's by its lead. */
type Chosen = "company" | `bot:${string}` | `team:${string}`;

/** The month the page shows: this one so far, or the month before, closed. */
type Period = "now" | "last";

const teamRowId = (lead: string) => `budget-team-${lead.replace(":", "-")}`;

/**
 * The company's money (ADR-024): this month's spend per Bot from Hermes's own accounting against
 * the company budget, each team's from the organization chart and each Bot's, and the Bots a
 * budget stopped. Everyone reads it; the superadmin sets budgets and lets a stopped Bot work
 * again. On a phone a budget opens in a sheet; in the wide frame the day-by-day spend, the
 * company's card, every budget in a table and the open one's editor share the page.
 */
function BudgetScreen() {
  const { t, i18n } = useTranslation();
  const botName = useBotNames();
  const wide = useWide();
  const state = useQuery({ ...orpc.budget.state.queryOptions(), meta: { ownErrorState: true } });
  const [period, setPeriod] = useState<Period>("now");
  const month = useMonthName(state.data?.month, wide);
  const lastMonth = useMonthName(state.data?.previous?.month, wide);

  const usage = wide ? (
    <Link
      id="budget-usage"
      to="/company/usage"
      className="pressable flex h-10 items-center gap-2 rounded-full bg-elevated ps-3 pe-4 text-footnote font-medium shadow-card hover:bg-elevated-hover compact:text-subhead [&_svg]:size-4.5"
    >
      <BarChart3 aria-hidden />
      {t("company.usage.link")}
    </Link>
  ) : (
    <Link
      id="budget-usage"
      to="/company/usage"
      aria-label={t("company.usage.link")}
      title={t("company.usage.link")}
      className={iconButtonVariants({ variant: "raised" })}
    >
      <BarChart3 aria-hidden />
    </Link>
  );

  return (
    <Page
      title={t("company.budget.title")}
      intro={
        !wide
          ? t("company.budget.intro")
          : period === "last" && lastMonth
            ? t("company.budget.wideIntroLast", { month: lastMonth })
            : month
              ? t("company.budget.wideIntro", { month })
              : t("company.budget.intro")
      }
      back={{ to: "/company" }}
      actions={
        <>
          <PauseAllButton wide={wide} />
          {usage}
        </>
      }
      width={wide ? "wide" : "column"}
    >
      {state.isPending ? (
        <ListSkeleton label={t("common.loading")} rows={4} />
      ) : state.isError ? (
        <LoadError
          message={t("company.budget.loadError")}
          retry={t("common.retry")}
          onRetry={() => void state.refetch()}
        />
      ) : (
        <>
          <PausedNotice className={wide ? "mb-4" : "mb-3"} />
          {period === "now" && state.data.pauseDelivery.total > 1 ? (
            <p className="mb-3 text-footnote text-ink-2">{t("company.budget.authority")}</p>
          ) : null}
          {period === "now" && state.data.missing.length > 0 ? (
            <p
              id="budget-missing"
              role="status"
              className="mb-3 px-4 text-footnote text-pretty text-ink-2"
            >
              {t("company.budget.missing", {
                bots: joinList(state.data.missing.map(botName), i18n.language),
              })}
            </p>
          ) : null}
          {period === "now"
            ? state.data.delivery.map(({ botId, action, status, workEnded }) => {
                const bot = botName(botId);
                const message =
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
                return message ? (
                  <p
                    key={botId}
                    role="status"
                    className="mb-3 px-4 text-footnote text-pretty text-ink-2"
                  >
                    {message}
                  </p>
                ) : null;
              })
            : null}
          <Segmented<Period>
            legend={t("company.budget.period")}
            value={period}
            onChange={setPeriod}
            surface="ground"
            options={[
              {
                value: "now",
                label: t("company.budget.thisMonth"),
                name: t("company.budget.thisMonth"),
              },
              {
                value: "last",
                label: t("company.budget.lastMonth"),
                name: t("company.budget.lastMonth"),
              },
            ]}
            className={wide ? "mb-4 w-80" : "mb-3"}
          />
          {period === "last" ? (
            <ClosedMonth month={state.data.previous} layout={wide ? "wide" : "phone"} />
          ) : wide ? (
            <WideBudget state={state.data} />
          ) : (
            <PhoneBudget state={state.data} />
          )}
        </>
      )}
    </Page>
  );
}

/** Every Bot Hermes lists and every Bot the server read spend for, most spent first. */
function useLines(state: BudgetMonth): { bots: BotLine[]; teams: TeamLine[] } {
  const listed = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  const chart = useQuery({
    ...orpc.organization.chart.queryOptions(),
    meta: { ownErrorState: true },
  });
  const { roster } = useShell();
  // The shell's roster is cached, so names and faces show before the list from Hermes arrives.
  const known = listed.data ?? roster.rows.map((row) => row.bot);
  const members = chart.data?.members ?? [];
  const titles = new Map(
    members.filter((member) => member.kind === "bot").map((member) => [member.ref, member.title]),
  );
  const line = (id: string, name: string, bot: Bot | null): BotLine => ({
    id,
    name,
    bot,
    standing: budgetStanding(state, { botId: id, team: null }),
    spend: state.bots.find((each) => each.botId === id),
    title: titles.get(id) ?? null,
  });
  // A Bot deleted this month is no longer listed but still counts toward the company's spend.
  const bots = [
    ...known.map((bot) => line(bot.id, bot.name, bot)),
    ...state.bots
      .filter((spend) => !known.some((bot) => bot.id === spend.botId))
      .map((spend) => line(spend.botId, spend.botId, null)),
  ].sort((a, b) => b.standing.spentCents - a.standing.spentCents || a.name.localeCompare(b.name));
  const nameOf = (id: string) => bots.find((each) => each.id === id)?.name ?? id;
  const teams = state.teams.map((team): TeamLine => {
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
  return { bots, teams };
}

/** What stops a Bot or brings it near its limit, in words, with the colour that marks it. */
function useBotStatus(state: BudgetMonth) {
  const { t } = useTranslation();
  return (line: BotLine): { text: string; tone: "danger" | "warning" } | null => {
    const stoppedBy = line.spend?.stoppedBy ?? null;
    const team = state.teams.find((each) => each.lead === line.spend?.stopTeam)?.name ?? "";
    if (stoppedBy === "company")
      return { text: t("company.budget.stoppedCompany"), tone: "danger" };
    if (stoppedBy === "team")
      return { text: t("company.budget.stoppedTeam", { team }), tone: "danger" };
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

/** The subject an editor opens for a choice, with the mark its panel leads with. */
function useSubject(lines: { bots: BotLine[]; teams: TeamLine[] }) {
  const { t } = useTranslation();
  return (chosen: Chosen): BudgetSubject => {
    if (chosen.startsWith("bot:")) {
      const id = chosen.slice(4);
      const line = lines.bots.find((each) => each.id === id);
      return {
        scope: { botId: id, team: null },
        name: line?.name ?? id,
        mark: <Face line={line} size={44} />,
      };
    }
    if (chosen.startsWith("team:")) {
      const lead = chosen.slice(5);
      const team = lines.teams.find((each) => each.lead === lead);
      return {
        scope: { botId: null, team: lead },
        name: team?.name ?? lead,
        mark: <TeamMark team={team} size={44} />,
      };
    }
    return {
      scope: COMPANY_SCOPE,
      name: t("company.budget.company"),
      mark: <CompanyMark />,
    };
  };
}

function Face({ line, size }: { line: BotLine | undefined; size: 32 | 36 | 44 }) {
  if (!line) return null;
  return (
    <span className="flex-none">
      <BotFace botId={line.id} hue={line.bot ? hueForBot(line.bot) : undefined} size={size} />
    </span>
  );
}

const TEAM_MARK = {
  32: "size-8 text-footnote",
  36: "size-9 text-footnote",
  44: "size-11 text-subhead",
} as const;

/** A team's mark: its lead's face when the lead is a Bot, else the person's picture or initial. */
function TeamMark({ team, size }: { team: TeamLine | undefined; size: 32 | 36 | 44 }) {
  if (!team) return null;
  if (team.leadBot)
    return (
      <span className="flex-none">
        <BotFace
          botId={team.leadBot.id}
          hue={team.leadBot.bot ? hueForBot(team.leadBot.bot) : undefined}
          size={size}
        />
      </span>
    );
  return (
    <PersonMark
      name={team.name}
      picture={team.picture}
      className={cn("bg-fill-2 text-ink-2", TEAM_MARK[size])}
    />
  );
}

/** The company's mark: a round grey disc holding its building. */
function CompanyMark() {
  return (
    <span
      aria-hidden
      className="grid size-11 flex-none place-items-center rounded-full bg-fill-1 text-ink-2 [&_svg]:size-5"
    >
      <Building2 />
    </span>
  );
}

/**
 * The company's card: what the month has cost against the company budget, what is left and where
 * the month ends at this pace, with the share spent around its percent. A closed month says
 * whether the limit was reached and how many Bots a budget stopped in it.
 */
function CompanyCard({
  state,
  layout,
  closed = false,
  onEdit,
}: {
  state: BudgetMonth & { canEdit?: boolean };
  layout: "phone" | "wide";
  closed?: boolean;
  onEdit?: () => void;
}) {
  const { t } = useTranslation();
  const money = useMoney();
  const month = useMonthName(state.month);
  const standing = budgetStanding(state, COMPANY_SCOPE);
  const rule = standing.rule;
  const now = Date.now();
  const zone = useServerZone();
  const { days, today } = monthCalendar(state.month, now, zone);
  const left = rule ? rule.limitCents - standing.spentCents : 0;
  const remaining = days - today;
  const metered = (["memory", "apps"] as const).map((of) =>
    state[`${of}Spent`] > 0 ? (
      <p key={of} className="text-footnote text-ink-2 tabular-nums">
        {t(`company.budget.${of}Spent`, { amount: money(Math.round(state[`${of}Spent`] * 100)) })}
      </p>
    ) : null,
  );
  const stopped = state.bots.filter((bot) => bot.stoppedBy !== null).length;
  const first = closed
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
            : t("company.budget.left", { count: remaining, left: money(left) });
  const projected = closed ? null : projectedCents(standing.spentCents, state.month, now, zone);
  const pace = closed
    ? stopped === 0
      ? t("company.budget.stoppedNone")
      : t("company.budget.stoppedCount", { count: stopped })
    : projected !== null
      ? t("company.budget.pace", { projected: money(projected) })
      : null;
  const ring =
    rule && standing.share !== null ? (
      <SpendRing
        share={standing.share}
        warnPercent={rule.warnPercent}
        size={layout === "phone" ? "lg" : "md"}
        caption={layout === "phone" ? t("company.budget.ofTheLimit") : undefined}
      />
    ) : null;
  const edit =
    !closed && state.canEdit && onEdit ? (
      <Button size="sm" data-action="edit-budget" onClick={onEdit}>
        {rule ? t("company.budget.change") : t("company.budget.set")}
        <span className="sr-only"> {t("company.budget.company")}</span>
      </Button>
    ) : null;

  if (layout === "phone")
    return (
      <section
        id="budget-company"
        aria-label={t("company.budget.company")}
        className={cn(spendCardClass, "flex items-center gap-3.5 py-4.5 ps-5 pe-4.5")}
      >
        <div className="min-w-0 flex-1">
          <p className="text-caption text-ink-2">
            {month
              ? t(closed ? "company.budget.monthWhole" : "company.budget.month", { month })
              : t("company.budget.company")}
          </p>
          <p className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5">
            <span className="font-heading text-figure tabular-nums">
              {money(standing.spentCents)}
            </span>
            {rule ? (
              <span className="text-footnote text-ink-2 tabular-nums">
                {t("company.budget.ofLimit", { limit: money(rule.limitCents) })}
              </span>
            ) : null}
          </p>
          {metered}
          {first ? <p className="mt-2 text-footnote text-pretty tabular-nums">{first}</p> : null}
          {pace ? (
            <p className="text-footnote text-pretty text-ink-2 tabular-nums">{pace}</p>
          ) : null}
          {edit ? <div className="mt-3">{edit}</div> : null}
        </div>
        {ring}
      </section>
    );

  return (
    <section
      id="budget-company"
      aria-label={t("company.budget.company")}
      className={cn(spendCardClass, "flex flex-col px-5 pt-4.5 pb-5")}
    >
      <div className="flex min-h-8 items-center gap-2">
        <p className="min-w-0 flex-1 text-caption text-ink-2 compact:text-footnote">
          {month ? t("company.budget.companyMonth", { month }) : t("company.budget.company")}
        </p>
        {edit}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-heading text-figure tabular-nums">{money(standing.spentCents)}</p>
          {rule ? (
            <p className="text-footnote text-ink-2 tabular-nums compact:text-subhead">
              {t("company.budget.ofLimitWide", { limit: money(rule.limitCents) })}
            </p>
          ) : null}
        </div>
        {ring}
      </div>
      <div className="mt-3.5 flex flex-col gap-1 text-footnote text-pretty tabular-nums compact:text-subhead">
        {metered}
        {first ? <p>{first}</p> : null}
        {pace ? <p className="text-ink-2">{pace}</p> : null}
        {rule && !closed ? (
          <p className="text-ink-2">{t("company.budget.warnAt", { percent: rule.warnPercent })}</p>
        ) : null}
      </div>
    </section>
  );
}

/** A Bot row's face, name, spend against its limit, meter and what stopped or warned it. */
function BotRowBody({
  line,
  said,
}: {
  line: BotLine;
  said: { text: string; tone: "danger" | "warning" } | null;
}) {
  return (
    <>
      <Face line={line} size={36} />
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="flex items-baseline gap-2">
          <span className="min-w-0 flex-1 truncate font-heading text-subhead">{line.name}</span>
          <SpentOf standing={line.standing} />
        </span>
        <RowMeter standing={line.standing} />
        {said ? <StatusLine tone={said.tone}>{said.text}</StatusLine> : null}
        {line.spend && line.spend.unpriced.length > 0 ? (
          <StatusLine tone="quiet" id={`budget-unpriced-${line.id}`}>
            <UnpricedUse spend={line.spend} />
          </StatusLine>
        ) : null}
      </span>
    </>
  );
}

/**
 * The month before, closed, to read only: the company's card and each Bot's spend in it against
 * the budget it had when the month ended; a note instead when no spend of it was kept.
 */
function ClosedMonth({ month, layout }: { month: BudgetMonth | null; layout: "phone" | "wide" }) {
  const { t } = useTranslation();
  if (!month)
    return (
      <EmptyState id="budget-last" title={t("company.budget.notRecordedTitle")}>
        {t("company.budget.notRecorded")}
      </EmptyState>
    );
  return <ClosedMonthView month={month} layout={layout} />;
}

function ClosedMonthView({ month, layout }: { month: BudgetMonth; layout: "phone" | "wide" }) {
  const { t } = useTranslation();
  const lines = useLines(month);
  const status = useBotStatus(month);
  const name = useMonthName(month.month) ?? month.month;
  // Only the Bots whose spend of that month was kept; a Bot made since had none.
  const bots = lines.bots.filter((line) => line.spend !== undefined);
  const list = (
    <section aria-labelledby="budget-last-bots" className="card pt-3.5 pb-1">
      <div className="flex items-baseline justify-between gap-3 px-4 pb-1">
        <h2 id="budget-last-bots" className="font-heading text-body">
          {t("company.budget.bots")}
        </h2>
        <span className="text-caption text-ink-3">{t("company.budget.botsCaption")}</span>
      </div>
      <ul>
        {bots.map((line, index) => (
          <li
            key={line.id}
            id={`budget-last-${line.id}`}
            data-stopped={line.spend?.stoppedBy ?? undefined}
            className="relative flex min-h-15 items-center gap-3 px-4 py-2"
          >
            {index > 0 ? (
              <span aria-hidden className="absolute inset-x-4 start-16 top-0 h-px bg-line" />
            ) : null}
            <BotRowBody line={line} said={status(line)} />
          </li>
        ))}
      </ul>
    </section>
  );
  const footer = (
    <p className="px-1 text-footnote text-pretty text-ink-2">
      {t("company.budget.lastFooter", { month: name })}
    </p>
  );
  if (layout === "phone")
    return (
      <div id="budget-last">
        <CompanyCard state={month} layout="phone" closed />
        <div className="mt-3 space-y-1.5">
          {list}
          {footer}
        </div>
      </div>
    );
  return (
    <div id="budget-last" className="grid grid-cols-[minmax(0,1fr)_20rem] items-start gap-4">
      <div className="space-y-1.5">
        {list}
        {footer}
      </div>
      <CompanyCard state={month} layout="wide" closed />
    </div>
  );
}

/** A row's spend against its limit, with "None" where there is no budget. */
function SpentOf({ standing }: { standing: BudgetStanding }) {
  const { t } = useTranslation();
  const money = useMoney();
  return (
    <span className="shrink-0 text-footnote tabular-nums">
      <span className="font-heading text-subhead">{money(standing.spentCents)}</span>
      <span className="text-ink-3">
        {" "}
        {t("company.budget.ofLimit", {
          limit: standing.rule ? money(standing.rule.limitCents) : t("company.budget.none"),
        })}
      </span>
    </span>
  );
}

/** A row's meter, or its empty track without a budget. */
function RowMeter({ standing }: { standing: BudgetStanding }) {
  return standing.rule && standing.share !== null ? (
    <BudgetMeter share={standing.share} warnPercent={standing.rule.warnPercent} />
  ) : (
    <NoBudgetMeter />
  );
}

/** A line under a row: a dot in its colour and the words. */
function StatusLine({
  tone,
  id,
  children,
}: {
  tone: "danger" | "warning" | "quiet";
  id?: string;
  children: ReactNode;
}) {
  return (
    <span id={id} className="flex items-start gap-1.5 text-caption text-pretty text-ink-2">
      <span
        aria-hidden
        className={cn(
          "mt-1.25 size-1.75 flex-none rounded-full",
          tone === "danger" ? "bg-danger" : tone === "warning" ? "bg-warning" : "bg-ink-3",
        )}
      />
      <span className={tone === "danger" ? "font-medium text-danger" : undefined}>{children}</span>
    </span>
  );
}

/** The phone's page: the company's card, the Bots' budgets and the teams', each opening a sheet. */
function PhoneBudget({ state }: { state: BudgetState }) {
  const { t } = useTranslation();
  const lines = useLines(state);
  const status = useBotStatus(state);
  const subjectOf = useSubject(lines);
  const [chosen, setChosen] = useState<Chosen>("company");
  const [open, setOpen] = useState(false);
  const edit = (next: Chosen) => {
    setChosen(next);
    setOpen(true);
  };
  const editable = state.canEdit;
  const row =
    "pressable flex w-full items-center gap-3 px-4 py-2 text-start hover:bg-fill-1 focus-visible:-outline-offset-2";

  return (
    <div>
      <CompanyCard state={state} layout="phone" onEdit={() => edit("company")} />

      <div className="mt-3 space-y-1.5">
        <section aria-labelledby="budget-bots" className="card pt-3.5 pb-1">
          <div className="flex items-baseline justify-between gap-3 px-4 pb-1">
            <h2 id="budget-bots" className="font-heading text-body">
              {t("company.budget.bots")}
            </h2>
            <span className="text-caption text-ink-3">{t("company.budget.botsCaption")}</span>
          </div>
          {lines.bots.length === 0 ? (
            <p className="px-4 py-3 text-footnote text-ink-2">{t("company.budget.noBots")}</p>
          ) : (
            <ul>
              {lines.bots.map((line, index) => {
                const stopped = line.spend?.stoppedBy ?? null;
                return (
                  <li
                    key={line.id}
                    id={`budget-bot-${line.id}`}
                    data-stopped={stopped ?? undefined}
                    className="relative"
                  >
                    {index > 0 ? (
                      <span
                        aria-hidden
                        className="absolute inset-x-4 start-16 top-0 h-px bg-line"
                      />
                    ) : null}
                    <button
                      type="button"
                      data-action={editable ? "edit-budget" : undefined}
                      onClick={() => edit(`bot:${line.id}`)}
                      className={cn(row, "min-h-15")}
                    >
                      <BotRowBody line={line} said={status(line)} />
                    </button>
                    {stopped && editable ? (
                      <div className="ps-16 pe-4 pb-2.5">
                        <ResumeButton botId={line.id} name={line.name} />
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        <p className="px-1 text-footnote text-pretty text-ink-2">{t("company.budget.footer")}</p>
      </div>

      {lines.teams.length > 0 ? (
        <div className="mt-4 space-y-1.5">
          <section aria-labelledby="budget-teams" className="card pt-3.5 pb-1">
            <div className="flex items-baseline justify-between gap-3 px-4 pb-1">
              <h2 id="budget-teams" className="font-heading text-body">
                {t("company.budget.teams")}
              </h2>
              <span className="text-caption text-ink-3">{t("company.budget.botsCaption")}</span>
            </div>
            <ul>
              {lines.teams.map((team, index) => (
                <li key={team.lead} id={teamRowId(team.lead)} className="relative">
                  {index > 0 ? (
                    <span aria-hidden className="absolute inset-x-4 start-16 top-0 h-px bg-line" />
                  ) : null}
                  <button
                    type="button"
                    data-action={editable ? "edit-budget" : undefined}
                    onClick={() => edit(`team:${team.lead}`)}
                    className={cn(row, "min-h-15")}
                  >
                    <TeamMark team={team} size={36} />
                    <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <span className="flex items-baseline gap-2">
                        <span className="min-w-0 flex-1 truncate font-heading text-subhead">
                          {t("company.budget.team", { name: team.name })}
                        </span>
                        <SpentOf standing={team.standing} />
                      </span>
                      <RowMeter standing={team.standing} />
                      <StatusLine tone={team.standing.level === "near" ? "warning" : "quiet"}>
                        {team.bots === 0
                          ? t("company.budget.teamEmpty")
                          : t("company.budget.teamBots", { count: team.bots })}
                        {team.standing.level === "near" && team.standing.rule
                          ? ` · ${t("company.budget.near", { percent: team.standing.rule.warnPercent })}`
                          : null}
                      </StatusLine>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
          <p className="px-1 text-footnote text-pretty text-ink-2">
            {t("company.budget.teamsFooter")}
          </p>
        </div>
      ) : null}

      <BudgetSheet open={open} onOpenChange={setOpen} state={state} subject={subjectOf(chosen)} />
    </div>
  );
}

/** The wide frame's page: the month's days and the company's card, then the table and its editor. */
function WideBudget({ state }: { state: BudgetState }) {
  const lines = useLines(state);
  const subjectOf = useSubject(lines);
  const [show, setShow] = useState<"bots" | "teams">("bots");
  const first: Chosen = lines.bots[0] ? `bot:${lines.bots[0].id}` : "company";
  const [chosen, setChosen] = useState<{ key: Chosen; times: number; focus: boolean } | null>(null);
  const key = chosen?.key ?? first;
  const choose = (next: Chosen, focus: boolean) =>
    setChosen((was) => ({ key: next, times: (was?.times ?? 0) + 1, focus }));
  const subject = subjectOf(key);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_20rem] gap-4">
      <DailySpend state={state} />
      <CompanyCard state={state} layout="wide" onEdit={() => choose("company", true)} />
      <BudgetTable
        state={state}
        lines={lines}
        show={show}
        onShow={(next) => {
          setShow(next);
          const lead = lines.teams[0]?.lead;
          choose(next === "teams" && lead ? `team:${lead}` : first, false);
        }}
        chosen={key}
        onChoose={choose}
      />
      <section aria-label={subject.name} className="card flex flex-col px-5 pt-4.5 pb-5">
        <BudgetEditor
          key={`${key}:${chosen?.times ?? 0}`}
          state={state}
          subject={subject}
          variant="panel"
          focus={chosen?.focus ?? false}
        />
      </section>
    </div>
  );
}

/** What each day of the month has cost so far, against the company budget's daily share. */
function DailySpend({ state }: { state: BudgetState }) {
  const { t, i18n } = useTranslation();
  const money = useMoney();
  const numbers = useNumbers();
  const monthName = useMonthName(state.month);
  const serverDays = useServerDaysNote();
  const { days, today } = monthCalendar(state.month, Date.now(), useServerZone());
  // The window ends today, so 30 days reach the first of the month on any day but the 31st.
  const usage = useQuery({
    ...orpc.budget.usage.queryOptions({ input: { days: today > 30 ? 90 : 30 } }),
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
  const pace = rule && days > 0 ? rule.limitCents / 100 / days : null;
  const top = Math.max(peak?.cost ?? 0, pace ?? 0) * 1.1;
  const ticks = [1, 7, 14, 21, 28]
    .filter((day) => day <= days)
    .map((day) => ({
      at: day - 1,
      label: day === 1 ? short.format(Date.parse(`${state.month}-01T12:00:00Z`)) : String(day),
    }));
  const peakWords = peak
    ? {
        day: numbers.day(peak.day),
        peak: money(Math.round((peak.cost ?? 0) * 100)),
      }
    : null;

  return (
    <section aria-labelledby="budget-daily" className="card px-5.5 pt-4.5 pb-4">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <h2 id="budget-daily" className="font-heading text-body compact:text-title">
            {t("company.budget.daily")}
          </h2>
          <p className="mt-0.5 text-footnote text-ink-2 tabular-nums compact:text-subhead">
            {usage.isError
              ? t("company.budget.dailyError")
              : usage.isPending
                ? null
                : peakWords && spentDays.length > 0
                  ? t("company.budget.dailyLine", {
                      average: money(Math.round((total / spentDays.length) * 100)),
                      ...peakWords,
                    })
                  : t("company.budget.sheet.noSpend")}
          </p>
          {serverDays ? <p className="text-footnote text-ink-2">{serverDays}</p> : null}
        </div>
        <div
          aria-hidden
          className="flex items-center gap-3.5 pt-0.5 text-caption text-ink-2 compact:text-footnote"
        >
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-face bg-ink" />
            {t("company.budget.legendSpent")}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-face bg-highlight ring-[1.5px] ring-ink ring-inset" />
            {t("company.budget.legendToday")}
          </span>
          {pace ? (
            <span className="flex items-center gap-1.5 tabular-nums">
              <span className="w-3.5 border-t-[1.5px] border-dashed border-ink-3" />
              {t("company.budget.legendPace", { share: money(Math.round(pace * 100)) })}
            </span>
          ) : null}
        </div>
      </div>
      <div aria-busy={usage.isPending} className="mt-4.5">
        <SpendBars
          days={chart}
          top={top}
          pace={pace}
          ticks={ticks}
          className="h-32"
          label={
            peakWords && monthName
              ? t("company.budget.chartLabel", {
                  month: monthName,
                  total: money(Math.round(total * 100)),
                  count: spentDays.length,
                  ...peakWords,
                })
              : t("company.budget.chartEmpty", { month: monthName ?? state.month })
          }
        />
      </div>
    </section>
  );
}

const COLUMNS =
  "grid grid-cols-[minmax(0,1.4fr)_4.5rem_4.5rem_minmax(0,1fr)_5.25rem] items-center gap-3 ps-3 pe-2.5";

/**
 * Who spent how much: a Bot's or a team's spend, limit and the share used, the open one marked;
 * a row's Change or Set opens it in the editor beside the table and takes the focus there.
 */
function BudgetTable({
  state,
  lines,
  show,
  onShow,
  chosen,
  onChoose,
}: {
  state: BudgetState;
  lines: { bots: BotLine[]; teams: TeamLine[] };
  show: "bots" | "teams";
  onShow: (show: "bots" | "teams") => void;
  chosen: Chosen;
  onChoose: (chosen: Chosen, focus: boolean) => void;
}) {
  const { t, i18n } = useTranslation();
  const status = useBotStatus(state);
  const editable = state.canEdit;

  return (
    <section aria-labelledby="budget-who" className="card px-2 pt-3.5 pb-2">
      <div className="flex min-h-8.5 items-center gap-3 ps-3 pe-2 pb-2.5">
        <h2 id="budget-who" className="min-w-0 flex-1 font-heading text-body compact:text-title">
          {t("company.budget.whoSpent")}
        </h2>
        {lines.teams.length > 0 ? (
          <FilterPills
            label={t("company.budget.show")}
            value={show}
            onChange={onShow}
            reset={null}
            options={[
              { value: "bots", label: t("company.budget.bots"), count: lines.bots.length },
              { value: "teams", label: t("company.budget.teams"), count: lines.teams.length },
            ]}
            surface="card"
          />
        ) : null}
      </div>
      <div aria-hidden className={cn(COLUMNS, "h-7 text-caption text-ink-3 compact:text-footnote")}>
        <span>{show === "bots" ? t("company.budget.colBot") : t("company.budget.colTeam")}</span>
        <span className="text-end">{t("company.budget.colSpent")}</span>
        <span className="text-end">{t("company.budget.colLimit")}</span>
        <span>{t("company.budget.colUse")}</span>
        <span />
      </div>
      <ul hidden={show !== "bots"} className="flex flex-col gap-0.5">
        {lines.bots.length === 0 ? (
          <li className="px-3 py-3 text-footnote text-ink-2">{t("company.budget.noBots")}</li>
        ) : (
          lines.bots.map((line) => {
            const said = status(line);
            const stopped = line.spend?.stoppedBy ?? null;
            const unpriced = line.spend && line.spend.unpriced.length > 0;
            return (
              <TableRow
                key={line.id}
                id={`budget-bot-${line.id}`}
                stopped={stopped}
                current={chosen === `bot:${line.id}`}
                onChoose={(focus) => onChoose(`bot:${line.id}`, focus)}
                editable={editable}
                mark={<Face line={line} size={32} />}
                name={line.name}
                role={
                  stopped ? null : unpriced && line.spend ? (
                    <span
                      id={`budget-unpriced-${line.id}`}
                      title={t("company.budget.unpriced")}
                      className="block truncate"
                    >
                      <UnpricedUse spend={line.spend} />
                    </span>
                  ) : said ? (
                    said.text
                  ) : (
                    line.title
                  )
                }
                standing={line.standing}
                stop={
                  stopped && said ? (
                    <>
                      <StatusLine tone="danger">{said.text}</StatusLine>
                      {editable ? <ResumeButton botId={line.id} name={line.name} /> : null}
                    </>
                  ) : null
                }
              />
            );
          })
        )}
      </ul>
      <ul hidden={show !== "teams"} className="flex flex-col gap-0.5">
        {lines.teams.map((team) => (
          <TableRow
            key={team.lead}
            id={teamRowId(team.lead)}
            stopped={null}
            current={chosen === `team:${team.lead}`}
            onChoose={(focus) => onChoose(`team:${team.lead}`, focus)}
            editable={editable}
            mark={<TeamMark team={team} size={32} />}
            name={t("company.budget.team", { name: team.name })}
            role={
              team.members.length === 0
                ? t("company.budget.teamEmpty")
                : joinList(team.members, i18n.language)
            }
            standing={team.standing}
            stop={null}
          />
        ))}
      </ul>
      <p className="mx-3 mt-2.5 mb-0.5 text-caption text-pretty text-ink-3 compact:text-footnote">
        {show === "bots" ? t("company.budget.botsFooter") : t("company.budget.teamsFooter")}
      </p>
    </section>
  );
}

function TableRow({
  id,
  stopped,
  current,
  onChoose,
  editable,
  mark,
  name,
  role,
  standing,
  stop,
}: {
  id: string;
  stopped: string | null;
  current: boolean;
  onChoose: (focus: boolean) => void;
  editable: boolean;
  mark: ReactNode;
  name: string;
  role: ReactNode;
  standing: BudgetStanding;
  stop: ReactNode;
}) {
  const { t } = useTranslation();
  const money = useMoney();
  const rule = standing.rule;
  const near = standing.level === "near" || standing.level === "reached";
  return (
    // The row answers a pointer anywhere on it; its name and its Change button are the keys to it.
    <li
      id={id}
      data-stopped={stopped ?? undefined}
      aria-current={current || undefined}
      onClick={() => onChoose(false)}
      className={cn(
        "cursor-pointer rounded-xl transition-colors",
        current ? "bg-fill-1" : "hover:bg-fill-1",
      )}
    >
      <div className={cn(COLUMNS, "min-h-12.5 py-1.5")}>
        <button
          type="button"
          tabIndex={editable ? -1 : 0}
          aria-pressed={current}
          onClick={(event) => {
            event.stopPropagation();
            onChoose(false);
          }}
          className="flex min-w-0 items-center gap-2.5 rounded-lg text-start"
        >
          {mark}
          <span className="flex min-w-0 flex-col">
            <span className="truncate font-heading text-subhead compact:text-title">{name}</span>
            {role ? (
              <span className="truncate text-caption text-ink-3 compact:text-footnote">{role}</span>
            ) : null}
          </span>
        </button>
        <span className="text-end text-subhead font-medium tabular-nums compact:text-body">
          {money(standing.spentCents)}
        </span>
        <span className="text-end text-subhead text-ink-2 tabular-nums compact:text-body">
          {rule ? money(rule.limitCents) : t("company.budget.none")}
        </span>
        <span className="flex min-w-0 items-center gap-2.5">
          <span className="min-w-0 flex-1">
            <RowMeter standing={standing} />
          </span>
          <span
            className={cn(
              "w-8.5 text-end text-caption tabular-nums compact:text-footnote",
              near ? "text-ink" : "text-ink-3",
            )}
          >
            {rule && standing.share !== null
              ? t("company.budget.percent", { percent: Math.round(standing.share * 100) })
              : null}
          </span>
        </span>
        {editable ? (
          <Button
            size="sm"
            data-action="edit-budget"
            onClick={(event) => {
              event.stopPropagation();
              onChoose(true);
            }}
            className="bg-elevated ring-1 ring-line ring-inset hover:bg-elevated-hover"
          >
            {rule ? t("company.budget.change") : t("company.budget.set")}
            <span className="sr-only"> {name}</span>
          </Button>
        ) : (
          <span />
        )}
      </div>
      {stop ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 ps-14.5 pe-2.5 pb-2.5">
          {stop}
        </div>
      ) : null}
    </li>
  );
}
