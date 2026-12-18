import { budgetStanding, COMPANY_SCOPE } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import type { ReactNode } from "react";

import { BudgetMeter, useMoney, useMonthName } from "@/components/company/budget";
import { StackedFaces, useAtWork, type useHubBoard } from "@/components/company/hub";
import { useBotNames } from "@/lib/use-bot-names";
import { orpc } from "@/utils/orpc";

/** A grey block where a figure shows once its query answers. */
function Pending({ className }: { className: string }) {
  return (
    <span aria-hidden className={`inline-block animate-pulse rounded-md bg-fill-2 ${className}`} />
  );
}

/** The month's spend, its budget and the decisions and goals the summary counts, from one place. */
function useMonth() {
  const budget = useQuery({ ...orpc.budget.state.queryOptions(), meta: { ownErrorState: true } });
  const decisions = useQuery({
    ...orpc.company.decisions.queryOptions({ input: { status: "pending", limit: 100 } }),
    meta: { ownErrorState: true },
  });
  const goals = useQuery({ ...orpc.goals.state.queryOptions(), meta: { ownErrorState: true } });
  const standing = budget.data ? budgetStanding(budget.data, COMPANY_SCOPE) : null;
  const open = goals.data?.goals;
  const rising =
    open?.filter(
      (goal) => goal.thisWeek && goal.lastWeek && goal.thisWeek.value > goal.lastWeek.value,
    ).length ?? 0;
  const top = budget.data?.bots.reduce<{ botId: string; spent: number } | null>(
    (best, bot) => (bot.spent > (best?.spent ?? 0) ? bot : best),
    null,
  );
  return {
    budget,
    standing,
    rule: standing?.rule ?? null,
    pending: decisions.data?.decisions,
    open,
    rising,
    top: top ?? null,
  };
}

/** The spend against the budget: the figure, the lime meter with its warning tick and the shares. */
function BudgetFigure({
  data,
  size,
  caption,
}: {
  data: ReturnType<typeof useMonth>;
  size: "phone" | "wide";
  caption: (percent: number) => string;
}) {
  const { t } = useTranslation();
  const money = useMoney();
  const month = useMonthName(data.budget.data?.month);
  const { standing, rule } = data;
  return (
    <>
      <span className="flex items-baseline justify-between gap-3">
        <span className="text-footnote text-ink-2 compact:text-subhead">
          {month ? t("company.summary.soFar", { month }) : t("company.summary.label")}
        </span>
        <span className="text-caption text-ink-3 compact:text-footnote">
          {t("company.budgetRow")}
        </span>
      </span>
      <span className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5">
        {standing ? (
          <span
            className={cn(
              "font-heading tabular-nums",
              size === "phone" ? "text-figure" : "text-large",
            )}
          >
            {money(standing.spentCents)}
          </span>
        ) : (
          <Pending className="my-1.5 h-8 w-32" />
        )}
        {rule ? (
          <span className="font-heading text-title text-ink-3 tabular-nums">
            {t("company.summary.limit", { limit: money(rule.limitCents) })}
          </span>
        ) : null}
      </span>
      {rule && standing?.share != null ? (
        <>
          <span className={cn("block", size === "phone" ? "mt-3" : "mt-2.5")}>
            <BudgetMeter share={standing.share} warnPercent={rule.warnPercent} size="lg" />
          </span>
          <span className="mt-2 flex justify-between gap-3 text-caption text-ink-2 tabular-nums compact:text-footnote">
            <span>{caption(Math.round(standing.share * 100))}</span>
            <span className="text-end">
              {size === "phone"
                ? t("company.summary.warnsAt", { percent: rule.warnPercent })
                : t("company.budget.warnAt", { percent: rule.warnPercent })}
            </span>
          </span>
        </>
      ) : data.budget.data ? (
        <span className="mt-1 block text-footnote text-ink-2 compact:text-subhead">
          {t("company.summary.noBudget")}
        </span>
      ) : null}
    </>
  );
}

/** One count under the spend: the figure in Roundo, what it counts beside it, opening its screen. */
function Figure({
  id,
  to,
  value,
  children,
}: {
  id: string;
  to: "/company/decisions" | "/company/goals";
  value: number | undefined;
  children: ReactNode;
}) {
  return (
    <Link
      id={id}
      to={to}
      className="flex min-h-16 min-w-0 flex-1 items-center gap-2.5 rounded-xl focus-visible:outline-offset-2"
    >
      {value === undefined ? (
        <Pending className="h-8 w-8" />
      ) : (
        <span className="font-heading text-large tabular-nums">{value}</span>
      )}
      <span className="min-w-0 text-footnote text-pretty text-ink-2">{children}</span>
    </Link>
  );
}

/**
 * The month at the head of the Company page on a phone, on one card: the company's spend against
 * its budget with the share it warns at, then the decisions waiting for a person and the open goals
 * with how many rose since last week. Each part opens its screen.
 */
export function CompanySummary() {
  const { t } = useTranslation();
  const month = useMonth();
  const waiting = month.pending?.length;
  const open = month.open;

  return (
    <section
      id="company-summary"
      aria-label={t("company.summary.label")}
      className="card px-4 pt-4"
    >
      <Link
        to="/company/budget"
        id="company-summary-budget"
        className="block rounded-2xl focus-visible:outline-offset-4"
      >
        <BudgetFigure
          data={month}
          size="phone"
          caption={(percent) => t("company.summary.spent", { percent })}
        />
      </Link>
      <div className="mt-3.5 flex hairline-t">
        <Figure id="company-summary-decisions" to="/company/decisions" value={waiting}>
          {t("company.summary.decisions", { count: waiting ?? 0 })}
        </Figure>
        <span aria-hidden className="mx-4 my-3.5 w-px bg-line" />
        <Figure id="company-summary-goals" to="/company/goals" value={open?.length}>
          {month.rising > 0
            ? t("company.summary.goalsRising", { count: open?.length ?? 0, rising: month.rising })
            : t("company.summary.goals", { count: open?.length ?? 0 })}
        </Figure>
      </div>
    </section>
  );
}

/** One of the wide frame's figures: what it counts, the number with its unit, and a line below. */
function WideFigure({
  id,
  to,
  label,
  value,
  unit,
  children,
}: {
  id: string;
  to: "/company/decisions" | "/company/goals" | "/";
  label: string;
  value: number | undefined;
  unit: string;
  children: ReactNode;
}) {
  return (
    <Link
      id={id}
      to={to}
      className="pressable flex min-w-0 flex-col card px-4.5 py-4 hover:bg-elevated-hover"
    >
      <span className="text-footnote text-ink-2 compact:text-subhead">{label}</span>
      <span className="mt-0.5 flex items-baseline gap-1.5">
        {value === undefined ? (
          <Pending className="my-1 h-7 w-8" />
        ) : (
          <span className="font-heading text-large tabular-nums">{value}</span>
        )}
        <span className="text-footnote text-ink-2 compact:text-subhead">{unit}</span>
      </span>
      <span className="min-h-3 flex-1" />
      {children}
    </Link>
  );
}

/**
 * The month at the head of the Company page in the wide frame, as four figures: the spend against
 * the budget and who spent most, the decisions waiting with whose they are, the open goals with
 * how many rose, and the Bots at work now.
 */
export function CompanyFigures({ board }: { board: ReturnType<typeof useHubBoard> }) {
  const { t } = useTranslation();
  const money = useMoney();
  const botName = useBotNames();
  const month = useMonth();
  const working = useAtWork(board);
  const pendingBots = [
    ...new Set((month.pending ?? []).flatMap((view) => (view.bot ? [view.bot] : []))),
  ];
  const workingIds = working.map((row) => row.id);
  const names = (ids: readonly string[]) => ids.slice(0, 3).map(botName).join(", ");

  return (
    <section
      id="company-summary"
      aria-label={t("company.summary.label")}
      className="grid grid-cols-[2fr_1fr_1fr_1fr] gap-3"
    >
      <Link
        to="/company/budget"
        id="company-summary-budget"
        className="pressable flex min-w-0 flex-col card px-4.5 py-4 hover:bg-elevated-hover"
      >
        <BudgetFigure
          data={month}
          size="wide"
          caption={(percent) =>
            month.top && month.top.spent > 0
              ? t("company.summary.spentTop", {
                  percent,
                  bot: botName(month.top.botId),
                  spent: money(Math.round(month.top.spent * 100)),
                })
              : t("company.summary.spent", { percent })
          }
        />
      </Link>
      <WideFigure
        id="company-summary-decisions"
        to="/company/decisions"
        label={t("company.summary.waiting")}
        value={month.pending?.length}
        unit={t("company.summary.decisionsUnit", { count: month.pending?.length ?? 0 })}
      >
        {pendingBots.length > 0 ? (
          <span className="flex min-w-0 items-center gap-2">
            <StackedFaces ids={pendingBots} max={3} />
            <span className="truncate text-caption text-ink-3 compact:text-footnote">
              {names(pendingBots)}
            </span>
          </span>
        ) : null}
      </WideFigure>
      <WideFigure
        id="company-summary-goals"
        to="/company/goals"
        label={t("company.summary.openGoals")}
        value={month.open?.length}
        unit={t("company.summary.goalsUnit", { count: month.open?.length ?? 0 })}
      >
        {month.rising > 0 ? (
          <span className="flex items-center gap-1 text-caption text-ink-3 compact:text-footnote">
            <ArrowUpRight aria-hidden strokeWidth={2} className="size-3.5 flex-none text-ink" />
            {t("company.summary.higher", { count: month.rising })}
          </span>
        ) : null}
      </WideFigure>
      <WideFigure
        id="company-summary-working"
        to="/"
        label={t("company.summary.working")}
        value={working.length}
        unit={t("company.summary.botsUnit", { count: working.length })}
      >
        {workingIds.length > 0 ? (
          <span className="flex min-w-0 items-center gap-2">
            <StackedFaces ids={workingIds} max={3} />
            <span className="flex min-w-0 items-center gap-1.5 text-caption text-ink-3 compact:text-footnote">
              <span aria-hidden className="size-1.75 flex-none rounded-full bg-success" />
              <span className="truncate">{names(workingIds)}</span>
            </span>
          </span>
        ) : null}
      </WideFigure>
    </section>
  );
}
