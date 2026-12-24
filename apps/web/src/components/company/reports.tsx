import { companyMain } from "@novogent/api/schemas/bot-id";
import type { Bot } from "@novogent/api/schemas/bots";
import type {
  ReportKind,
  ReportSummary,
  ReportView,
  ScorecardLine,
} from "@novogent/api/schemas/reports";
import {
  dateFormat,
  openingLine,
  scorecardShare,
  useGoalTicks,
  useReportTicks,
} from "@novogent/core";
import { joinList, useTranslation } from "@novogent/i18n";
import { Button, IconButton, buttonVariants } from "@novogent/ui/components/button";
import { Select } from "@novogent/ui/components/select";
import { Skeleton } from "@novogent/ui/components/skeleton";
import { cn } from "@novogent/ui/lib/utils";
import { hueForBot } from "@novogent/tokens";
import { ORPCError } from "@orpc/client";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useId, useMemo, useState } from "react";
import { toast } from "sonner";

import { BotFace } from "@/components/bot-face";
import { useBotOptions } from "@/components/bot-options";
import { Markdown } from "@/components/chat/markdown";
import { CompanyCardLink } from "@/components/company/card-link";
import { useGoalNumber } from "@/components/company/goals";
import { Page } from "@/components/page";
import { useRosterWords } from "@/components/roster/words";
import { useWide } from "@/components/shell/browser";
import {
  Menu,
  MenuContent,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from "@/components/shell/menu";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";
import { ReadAloudButton } from "@/components/voice/read-aloud";
import { useCompanyZone } from "@novogent/core/queries";
import { useBotNames } from "@/lib/use-bot-names";
import { client, orpc } from "@/utils/orpc";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
/** How many weeks a goal's line on the wide scorecard draws, the chosen one last. */
const TREND_WEEKS = 6;

/** Reads the reports again when a Bot publishes one, and the scorecards when a goal's value moves. */
export function useReportsLive(): void {
  const queryClient = useQueryClient();
  const onChange = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: orpc.reports.key() });
  }, [queryClient]);
  useReportTicks({ client, onChange });
  useGoalTicks({ client, onChange });
}

/** A report's and a week's words in the person's language. */
export function useReportWords() {
  const { t, i18n } = useTranslation();
  const words = useRosterWords();
  const botName = useBotNames();
  const language = i18n.resolvedLanguage ?? i18n.language;
  const zone = useCompanyZone();
  return useMemo(() => {
    // The company's clock starts a week, so its first day is named there: a reader to the west would
    // see the Sunday before.
    const day = dateFormat(language, { day: "numeric", month: "long", timeZone: zone });
    const kind = (value: ReportKind) => t(`company.reports.kind.${value}`);
    return {
      kind,
      botName,
      week: (start: number) => t("company.reports.week", { date: day.format(start) }),
      when: (report: ReportSummary) => words.time(report.at, Date.now()),
      /** Who wrote it and what it is, for a list row that shows the time on its own. */
      by: (report: ReportSummary) =>
        t("company.reports.by", { bot: botName(report.botId), kind: kind(report.kind) }),
      byline: (report: ReportSummary) =>
        t("company.reports.byline", {
          bot: botName(report.botId),
          kind: kind(report.kind),
          time: words.time(report.at, Date.now()),
        }),
    };
  }, [t, words, botName, language, zone]);
}

/** A Bot's face in its own hue, or an empty dot for a Bot the company no longer has. */
function ReportFace({ bot, size }: { bot: Bot | undefined; size: number }) {
  return bot ? (
    <span className="shrink-0">
      <BotFace botId={bot.id} hue={hueForBot(bot)} size={size} />
    </span>
  ) : (
    <span
      aria-hidden
      className="shrink-0 rounded-full bg-fill-2"
      style={{ width: size, height: size }}
    />
  );
}

/**
 * A choice of one of the company's Bots, or nobody, drawn as the chosen Bot's face and name with
 * the list's chevron. `label` puts its words inside the control before the name; without it a
 * `<label htmlFor={id}>` elsewhere names it. A choice of a Bot the list lacks shows by its id.
 */
export function BotChoice({
  id,
  name,
  value,
  bots,
  none,
  label,
  face = 28,
  disabled = false,
  onChange,
  className,
}: {
  id: string;
  name: string;
  value: string | null;
  bots: readonly Bot[];
  none: string;
  label?: string;
  face?: number;
  disabled?: boolean;
  onChange: (value: string | null) => void;
  className?: string;
}) {
  const chosen = value === null ? undefined : bots.find((bot) => bot.id === value);
  const missing = value !== null && !chosen;
  const botOptions = useBotOptions(bots);
  return (
    <span
      data-disabled={disabled || undefined}
      className={cn("flex min-w-0 items-center gap-2 data-disabled:opacity-60", className)}
    >
      {chosen ? <ReportFace bot={chosen} size={face} /> : null}
      {label ? (
        <label htmlFor={id} className="shrink-0 text-ink-2">
          {label}
        </label>
      ) : null}
      <Select
        id={id}
        name={name}
        value={value ?? ""}
        disabled={disabled}
        options={[
          { value: "", label: none },
          ...(missing ? [{ value, label: value }] : []),
          ...botOptions,
        ]}
        // The chosen Bot's face stands before the control, so the control shows only its name.
        display={(option) => <span className="min-w-0 truncate">{option?.label}</span>}
        onValueChange={(next) => onChange(next || null)}
        bare
        className="gap-1 rounded-full font-medium data-disabled:opacity-100 [&>span>svg]:size-3.5 [&>span>svg]:text-ink-3"
      />
    </span>
  );
}

/**
 * Who writes the reviews: a field of the operating policy, so the owner's choice is in the change
 * log with its undo, and saving it moves the review routines to that Bot. The choice saves on its
 * button, so arrowing through the list does not move the routines each step. Wide, a white pill
 * beside the page's title; on a phone, a quiet line beside the reports' heading.
 */
export function ReviewBotPicker({
  reviewBot,
  policyUpdatedAt,
  bots,
  pill,
}: {
  reviewBot: string | null;
  policyUpdatedAt: number | null;
  bots: readonly Bot[];
  pill: boolean;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const fieldId = useId();
  const [draft, setDraft] = useState(reviewBot);
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const owner = access.data?.superadmin === true;
  const change = useMutation({
    mutationFn: async (botId: string | null) => {
      const { policy } = await client.company.policy();
      return client.company.setPolicy({
        policy: { ...policy, reviewBot: botId },
        updatedAt: policyUpdatedAt,
      });
    },
    onSuccess: (result, botId) => {
      queryClient.setQueryData(orpc.company.policy.queryKey(), result.view);
      void queryClient.invalidateQueries({ queryKey: orpc.reports.key() });
      void queryClient.invalidateQueries({ queryKey: orpc.company.audit.key() });
      if (result.applied && !result.applied.everyBot)
        toast.error(t("company.reports.reviews.notReached"));
      else if (botId)
        toast(
          t("company.reports.reviews.saved", {
            bot: bots.find((bot) => bot.id === botId)?.name ?? botId,
          }),
        );
      else toast(t("company.reports.reviews.stopped"));
    },
    onError: (error) => {
      if (error instanceof ORPCError && error.code === "CONFLICT") {
        void queryClient.invalidateQueries({ queryKey: orpc.reports.key() });
        void queryClient.invalidateQueries({ queryKey: orpc.company.policy.queryKey() });
        toast.error(t("company.policy.conflict"));
        return;
      }
      // The reviews act for the owner who chose the Bot, so this owner's own rights decide.
      const refused = error instanceof ORPCError && error.code === "REVIEWS_NEED_RIGHTS";
      toast.error(t(`company.reports.reviews.${refused ? "needsRights" : "failed"}`));
    },
  });
  const changed = draft !== reviewBot;

  return (
    <div className="flex min-w-0 items-center gap-2">
      <BotChoice
        id={fieldId}
        name="review-bot"
        value={draft}
        bots={bots}
        none={t("company.reports.reviews.none")}
        label={t("company.reports.reviews.by")}
        face={pill ? 28 : 22}
        disabled={!owner || change.isPending}
        onChange={setDraft}
        className={cn(
          "text-footnote compact:text-subhead",
          pill ? "h-10 rounded-full bg-elevated ps-1.5 pe-3.5" : "h-11 text-ink-2",
        )}
      />
      {owner && changed ? (
        <Button
          size="sm"
          variant="primary"
          data-action="save-review-bot"
          busy={change.isPending}
          onClick={() => change.mutate(draft)}
        >
          {t("company.reports.reviews.save")}
        </Button>
      ) : null}
    </div>
  );
}

/** A scorecard line's numbers and what reading it aloud says, in the person's language. */
export function useScorecardWords() {
  const { t, i18n } = useTranslation();
  const number = useGoalNumber();
  const language = i18n.resolvedLanguage ?? i18n.language;
  return useMemo(() => {
    const percent = new Intl.NumberFormat(language, { style: "percent", maximumFractionDigits: 0 });
    const amount = (value: number, unit: string) => `${number(value)} ${unit}`.trim();
    return {
      amount,
      progress: (line: ScorecardLine) => {
        const share = scorecardShare(line);
        return share === null
          ? null
          : t("company.reports.scorecard.progress", { percent: percent.format(share) });
      },
      said: (line: ScorecardLine) => {
        const target = amount(line.target, line.unit);
        if (!line.thisWeek)
          return t("company.reports.scorecard.lineSaidNone", { goal: line.title, target });
        const value = amount(line.thisWeek.value, line.unit);
        return line.lastWeek
          ? t("company.reports.scorecard.lineSaid", {
              goal: line.title,
              value,
              last: amount(line.lastWeek.value, line.unit),
              target,
            })
          : t("company.reports.scorecard.lineSaidNoLast", { goal: line.title, value, target });
      },
    };
  }, [t, number, language]);
}

type Week = { weekStart: number; measured: number; goals: number };

/**
 * The weekly scorecard on the Reports page: one tile per goal with its value that week and how it
 * moved since the week before, read aloud in the review Bot's voice (the default Bot's when nobody
 * writes the reviews). On a phone a card stepping through the weeks; wide, a row of white tiles
 * with each goal's last six weeks drawn under its value and the earlier weeks in a menu.
 */
function WeekScorecard({
  weeks,
  start,
  voice,
  wide,
}: {
  weeks: readonly Week[];
  /** A moment in the week to open on; the newest week without one. */
  start: number | undefined;
  voice: Bot | undefined;
  wide: boolean;
}) {
  const { t } = useTranslation();
  const words = useReportWords();
  const said = useScorecardWords();
  const headingId = useId();
  const [chosen, setChosen] = useState(start);
  const found = weeks.findIndex(
    (week) => chosen !== undefined && chosen >= week.weekStart && chosen < week.weekStart + WEEK_MS,
  );
  const index = Math.max(0, found);
  const week = weeks[index];
  const card = useQuery({
    ...orpc.reports.scorecard.queryOptions({ input: { weekStart: week?.weekStart } }),
    enabled: week !== undefined,
    meta: { ownErrorState: true },
  });
  // The weeks a goal's line draws, oldest first; each week's card is read once and kept.
  const span = wide ? weeks.slice(index, index + TREND_WEEKS).reverse() : [];
  const trendCards = useQueries({
    queries: span.map((each) => ({
      ...orpc.reports.scorecard.queryOptions({ input: { weekStart: each.weekStart } }),
      meta: { ownErrorState: true },
    })),
  });
  const trend = (goalId: string) =>
    trendCards.every((each) => each.data)
      ? trendCards.map(
          (each) =>
            each.data?.lines.find((line) => line.goalId === goalId)?.thisWeek?.value ?? null,
        )
      : null;

  const title = t("company.reports.scorecard.title");
  if (!week)
    return (
      <section
        aria-labelledby={headingId}
        className={cn(wide ? "space-y-3" : "card px-4 pt-3.5 pb-4")}
      >
        <h2
          id={headingId}
          className={cn("font-heading text-body compact:text-title", wide && "px-1")}
        >
          {title}
        </h2>
        <EmptyState id="scorecard-empty" quiet={!wide} className={wide ? undefined : "mt-2"}>
          {t("company.reports.scorecard.empty")}
        </EmptyState>
      </section>
    );

  const thisWeek = Date.now() >= week.weekStart && Date.now() < week.weekStart + WEEK_MS;
  const label = thisWeek
    ? `${words.week(week.weekStart)} · ${t("company.reports.thisWeek")}`
    : words.week(week.weekStart);
  const measured = t("company.reports.measured", { measured: week.measured, goals: week.goals });
  const lines = card.data?.lines ?? [];
  const listen =
    voice && lines.length > 0 ? (
      <ReadAloudButton
        look={wide ? "pill" : "disc"}
        botId={voice.id}
        name={voice.name}
        id={`scorecard-${week.weekStart}`}
        text={lines.map(said.said).join("\n")}
      />
    ) : null;
  const tiles = card.isPending ? (
    <ul
      aria-hidden
      className={cn(
        "grid",
        wide ? "grid-cols-3 gap-3 min-[1280px]:grid-cols-5" : "mt-3 grid-cols-3 gap-2",
      )}
    >
      {[0, 1, 2].map((each) => (
        <li key={each}>
          <Skeleton className={cn("h-20", wide ? "rounded-2xl" : "rounded-xl")} />
        </li>
      ))}
    </ul>
  ) : card.isError ? (
    <div className={wide ? undefined : "mt-3"}>
      <LoadError
        message={t("company.reports.loadError")}
        retry={t("common.retry")}
        onRetry={() => void card.refetch()}
      />
    </div>
  ) : lines.length === 0 ? (
    <EmptyState id="scorecard-empty" quiet={!wide} className={wide ? undefined : "mt-2"}>
      {t("company.reports.scorecard.empty")}
    </EmptyState>
  ) : (
    <ul
      className={cn(
        "grid",
        wide ? "grid-cols-3 gap-3 min-[1280px]:grid-cols-5" : "mt-3 grid-cols-3 gap-2",
      )}
    >
      {lines.map((line) => (
        <ScoreTile
          key={line.goalId}
          line={line}
          wide={wide}
          trend={wide ? trend(line.goalId) : null}
        />
      ))}
    </ul>
  );

  if (wide)
    return (
      <section aria-labelledby={headingId}>
        <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 px-1">
          <h2 id={headingId} className="font-heading text-body compact:text-title">
            {title}
          </h2>
          <p
            aria-live="polite"
            className="min-w-0 flex-1 text-footnote text-ink-2 compact:text-subhead"
          >
            {`${label} · ${measured}`}
          </p>
          {weeks.length > 1 ? (
            <Menu>
              <MenuTrigger
                data-action="earlier-scorecards"
                className={cn(buttonVariants({ variant: "quiet", size: "sm" }), "text-ink-2")}
              >
                {t("company.reports.earlier")}
              </MenuTrigger>
              <MenuContent align="end">
                <MenuRadioGroup
                  value={String(week.weekStart)}
                  onValueChange={(value) => setChosen(Number(value))}
                >
                  {weeks.map((each) => (
                    <MenuRadioItem key={each.weekStart} value={String(each.weekStart)}>
                      {words.week(each.weekStart)}
                    </MenuRadioItem>
                  ))}
                </MenuRadioGroup>
              </MenuContent>
            </Menu>
          ) : null}
          {listen}
        </div>
        {tiles}
      </section>
    );

  const older = weeks[index + 1];
  const newer = index > 0 ? weeks[index - 1] : undefined;
  return (
    <section aria-labelledby={headingId} className="card ps-4 pe-3.5 pt-3.5 pb-2">
      <div className="flex items-center gap-1.5">
        <div className="min-w-0 flex-1">
          <h2 id={headingId} className="font-heading text-body">
            {title}
          </h2>
          <p aria-live="polite" className="truncate text-footnote text-ink-2">
            {label}
          </p>
        </div>
        <IconButton
          variant="filled"
          label={t("company.reports.previousWeek")}
          disabled={!older}
          onClick={() => older && setChosen(older.weekStart)}
        >
          <ChevronLeft aria-hidden />
        </IconButton>
        <IconButton
          variant="filled"
          label={t("company.reports.nextWeek")}
          disabled={!newer}
          onClick={() => newer && setChosen(newer.weekStart)}
        >
          <ChevronRight aria-hidden />
        </IconButton>
      </div>
      {tiles}
      <div className="mt-1.5 flex min-h-11 items-center gap-2">
        <span className="min-w-0 flex-1 text-caption text-ink-3">{measured}</span>
        {listen}
      </div>
    </section>
  );
}

/**
 * One goal of the week: its value, how far it moved since the week before, and wide, its target
 * and its last weeks as a line. How much of the target it reached is read by a screen reader.
 */
function ScoreTile({
  line,
  wide,
  trend,
}: {
  line: ScorecardLine;
  wide: boolean;
  trend: (number | null)[] | null;
}) {
  const { t } = useTranslation();
  const words = useScorecardWords();
  const progress = words.progress(line);
  const now = line.thisWeek?.value ?? null;
  const last = line.lastWeek?.value ?? null;
  const moved = now !== null && last !== null ? now - last : null;
  const change =
    now === null ? (
      last !== null ? (
        <span className="truncate">
          {t("company.reports.scorecard.lastWeek", { value: words.amount(last, line.unit) })}
        </span>
      ) : null
    ) : moved === null ? null : moved === 0 ? (
      <span className="truncate">{t("company.reports.scorecard.same")}</span>
    ) : (
      <>
        {moved > 0 ? (
          <ArrowUp aria-hidden strokeWidth={2.2} className="size-3.25 shrink-0" />
        ) : (
          <ArrowDown aria-hidden strokeWidth={2.2} className="size-3.25 shrink-0" />
        )}
        <span aria-hidden className="truncate">
          {words.amount(Math.abs(moved), line.unit)}
        </span>
        <span className="sr-only">
          {t(moved > 0 ? "company.reports.scorecard.up" : "company.reports.scorecard.down", {
            value: words.amount(Math.abs(moved), line.unit),
          })}
        </span>
      </>
    );

  return (
    <li
      id={`scorecard-line-${line.goalId}`}
      className={cn(
        "min-w-0",
        wide
          ? "rounded-2xl bg-elevated px-4 py-3.5 shadow-card"
          : "rounded-xl bg-fill-1 py-2.5 ps-3 pe-2",
      )}
    >
      <p
        className={cn(
          "truncate",
          wide ? "text-footnote text-ink-2 compact:text-subhead" : "text-caption text-ink-3",
        )}
      >
        {line.title}
      </p>
      <p
        className={cn(
          "flex items-center truncate font-heading tabular-nums",
          wide ? "mt-1 h-8.5" : "mt-0.5",
          now === null ? "text-title text-ink-2" : wide ? "text-large" : "text-headline",
        )}
      >
        {now === null ? t("company.reports.scorecard.notMeasured") : words.amount(now, line.unit)}
      </p>
      <p
        className={cn(
          "mt-0.5 flex min-h-4 min-w-0 items-center gap-0.75 text-caption text-ink-2 tabular-nums",
          wide && "compact:min-h-3.5 compact:text-footnote",
        )}
      >
        {change}
        {wide ? (
          <span className="ms-auto shrink-0 ps-1 text-ink-3">
            {t("company.reports.scorecard.target", {
              value: words.amount(line.target, line.unit),
            })}
          </span>
        ) : null}
        {progress ? <span className="sr-only">, {progress}</span> : null}
      </p>
      {wide ? <Trend line={line} values={trend} /> : null}
    </li>
  );
}

/**
 * A goal's last weeks as a line, oldest first, with a dot on the chosen week: solid when it was
 * measured, hollow at the end of a dashed line when it was not.
 */
function Trend({ line, values }: { line: ScorecardLine; values: (number | null)[] | null }) {
  const { t, i18n } = useTranslation();
  const words = useScorecardWords();
  const known = (values ?? []).flatMap((value, at) => (value === null ? [] : [{ at, value }]));
  const first = known[0];
  if (!values || !first) return <div aria-hidden className="mt-3 h-8.5" />;
  const low = Math.min(...known.map((each) => each.value));
  const high = Math.max(...known.map((each) => each.value));
  const step = values.length > 1 ? 120 / (values.length - 1) : 0;
  const point = ({ at, value }: { at: number; value: number }) =>
    [at * step, 30 - ((value - low) / (high - low || 1)) * 26] as const;
  const points = known.map(point);
  const end = points[points.length - 1] ?? point(first);
  const measured = values[values.length - 1] !== null;
  const dot = measured ? end : ([120, end[1]] as const);
  const text = (list: readonly (readonly [number, number])[]) =>
    list.map(([x, y]) => `${x},${y.toFixed(1)}`).join(" ");
  return (
    <div
      role="img"
      aria-label={t("company.reports.scorecard.trend", {
        goal: line.title,
        count: values.length,
        values: joinList(
          known.map((each) => words.amount(each.value, line.unit)),
          i18n.language,
        ),
      })}
      className="relative mt-3 h-8.5"
    >
      <svg
        aria-hidden
        viewBox="0 0 120 34"
        preserveAspectRatio="none"
        className="size-full overflow-visible"
      >
        {points.length > 1 ? (
          <polyline
            points={text(points)}
            fill="none"
            vectorEffect="non-scaling-stroke"
            strokeWidth={1.8}
            strokeLinejoin="round"
            strokeLinecap="round"
            className="stroke-ink"
          />
        ) : null}
        {measured ? null : (
          <polyline
            points={text([end, dot])}
            fill="none"
            vectorEffect="non-scaling-stroke"
            strokeWidth={1.5}
            strokeDasharray="3 4"
            className="stroke-ink-3"
          />
        )}
      </svg>
      <span
        aria-hidden
        className={cn(
          "absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.5px] ring-2 ring-elevated",
          measured ? "border-ink bg-ink" : "border-ink-3 bg-elevated",
        )}
        style={{ left: `${(dot[0] / 120) * 100}%`, top: `${(dot[1] / 34) * 100}%` }}
      />
    </div>
  );
}

/** One report as its Bot wrote it, read again when it is published anew; a missing one says so. */
export function useReport(id: string) {
  const report = useQuery({
    ...orpc.reports.report.queryOptions({ input: { id } }),
    meta: { ownErrorState: true },
    retry: (count, error) =>
      !(error instanceof ORPCError && error.code === "NOT_FOUND") && count < 3,
  });
  return {
    report,
    missing: report.error instanceof ORPCError && report.error.code === "NOT_FOUND",
  };
}

/** The report keeps its author's company ID even while the roster loads. */
export function ReportAuthor({
  botId,
  bot,
  name,
  size,
}: {
  botId: string;
  bot: Bot | undefined;
  name: string;
  size: number;
}) {
  return (
    <Link
      to="/bots/$botId"
      params={{ botId }}
      aria-label={name}
      title={name}
      className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-face"
    >
      <ReportFace bot={bot} size={size} />
    </Link>
  );
}

/** One published report in the list, opening it: on its own page on a phone, beside the list wide. */
function ReportRow({
  report,
  bot,
  wide,
  current,
}: {
  report: ReportSummary;
  bot: Bot | undefined;
  wide: boolean;
  current: boolean;
}) {
  const words = useReportWords();
  const opening = useMemo(() => (wide ? "" : openingLine(report.opening)), [wide, report.opening]);
  return (
    <li
      className={cn(
        "relative",
        !wide &&
          "not-first:before:absolute not-first:before:inset-x-0 not-first:before:start-17 not-first:before:end-4 not-first:before:top-0 not-first:before:h-px not-first:before:bg-line",
      )}
    >
      <Link
        id={`report-${report.id}`}
        to="/company/reports/$reportId"
        params={{ reportId: report.id }}
        resetScroll={!wide}
        aria-current={current ? "true" : undefined}
        data-current={current || undefined}
        className={cn(
          "flex gap-3 focus-visible:-outline-offset-2",
          wide
            ? "h-15 items-center rounded-2xl px-3 transition-colors hover:bg-fill-1 data-current:bg-fill-1"
            : "items-start rounded-3xl px-4 py-3",
        )}
      >
        <span className={wide ? undefined : "mt-0.5"}>
          <ReportFace bot={bot} size={wide ? 36 : 40} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-px">
          <span className="flex items-baseline gap-2">
            <span className="min-w-0 flex-1 truncate font-heading text-subhead compact:text-title">
              {report.title}
            </span>
            <span className="shrink-0 text-caption text-ink-3 tabular-nums compact:text-footnote">
              {words.when(report)}
            </span>
          </span>
          <span className="truncate text-caption text-ink-3 compact:text-footnote">
            {words.by(report)}
          </span>
          {!wide && opening ? (
            <span className="mt-0.5 truncate text-footnote text-ink-2">{opening}</span>
          ) : null}
        </span>
      </Link>
    </li>
  );
}

/** The open report beside the list, wide: its Bot, title and byline, reading aloud, then the text. */
function ReportArticle({ id, bots }: { id: string; bots: ReadonlyMap<string, Bot> }) {
  const { t } = useTranslation();
  const words = useReportWords();
  const headingId = useId();
  const { report, missing } = useReport(id);
  const view: ReportView | undefined = report.data;
  const bot = view ? bots.get(view.botId) : undefined;

  return (
    <div className="card min-w-0 px-8 pt-6 pb-7">
      {report.isPending ? (
        <div aria-hidden className="space-y-4">
          <div className="flex items-center gap-3.5">
            <Skeleton className="size-12 shrink-0 rounded-face" />
            <Skeleton className="h-6 w-1/2" />
          </div>
          <Skeleton className="h-3 w-3/4" />
          <Skeleton className="h-3 w-2/3" />
        </div>
      ) : missing ? (
        <EmptyState role="alert" quiet>
          {t("company.reports.notFound")}
        </EmptyState>
      ) : report.isError || !view ? (
        <LoadError
          message={t("company.reports.loadError")}
          retry={t("common.retry")}
          onRetry={() => void report.refetch()}
        />
      ) : (
        <article id="report-body" aria-labelledby={headingId}>
          <div className="flex flex-wrap items-start gap-x-3.5 gap-y-3">
            <ReportAuthor botId={view.botId} bot={bot} name={words.botName(view.botId)} size={48} />
            <div className="min-w-[min(100%,14rem)] flex-1">
              <h2 id={headingId} className="font-heading text-headline text-balance break-words">
                {view.title}
              </h2>
              <p className="mt-0.5 text-footnote text-ink-2 compact:text-subhead">
                {words.byline(view)}
              </p>
            </div>
            {bot ? (
              <ReadAloudButton
                look="main"
                botId={bot.id}
                name={words.botName(view.botId)}
                id={`report-${view.id}`}
                text={view.body}
              />
            ) : null}
          </div>
          <div className="mt-5 max-w-155 pt-4.5 text-body break-words hairline-t compact:text-title">
            <Markdown text={view.body} />
            {view.cardId ? (
              <div className="mt-4.5">
                <CompanyCardLink cardId={view.cardId} />
              </div>
            ) : null}
          </div>
        </article>
      )}
    </div>
  );
}

/**
 * Reports (ADR-024): the weekly scorecard composed from the goals, who writes the reviews, and
 * every report the Bots published, newest first. Wide, the list stands beside the open report,
 * the newest until one is picked; on a phone a report opens on its own page.
 */
export function ReportsScreen({
  reportId,
  week,
}: {
  /** The report open beside the list, wide; null for the newest. */
  reportId: string | null;
  /** A moment in the week the scorecard opens on. */
  week?: number;
}) {
  const { t } = useTranslation();
  const wide = useWide();
  useReportsLive();
  const state = useQuery({
    ...orpc.reports.state.queryOptions({ input: {} }),
    meta: { ownErrorState: true },
  });
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  const botsById = new Map((bots.data ?? []).map((bot) => [bot.id, bot]));
  const data = state.data;
  const voice = data?.reviewBot ? botsById.get(data.reviewBot) : companyMain(bots.data ?? []);
  // The saved choice is the picker's start, so a change saved anywhere resets it.
  const picker = data ? (
    <ReviewBotPicker
      key={data.policyUpdatedAt ?? "defaults"}
      policyUpdatedAt={data.policyUpdatedAt}
      reviewBot={data.reviewBot}
      bots={bots.data ?? []}
      pill={wide}
    />
  ) : null;
  const open = reportId ?? data?.reports[0]?.id ?? null;

  return (
    <Page
      title={t("company.reports.title")}
      intro={t("company.reports.intro")}
      back={wide && reportId ? undefined : { to: "/company" }}
      aside={wide ? picker : undefined}
      width={wide ? "wide" : "column"}
    >
      {state.isPending ? (
        <ListSkeleton label={t("common.loading")} rows={4} />
      ) : state.isError || !data ? (
        <LoadError
          message={t("company.reports.loadError")}
          retry={t("common.retry")}
          onRetry={() => void state.refetch()}
        />
      ) : wide ? (
        <div className="space-y-5">
          <WeekScorecard key={week} weeks={data.scorecards} start={week} voice={voice} wide />
          {open === null ? (
            <EmptyState id="reports-empty">{t("company.reports.empty")}</EmptyState>
          ) : (
            <div className="grid grid-cols-[minmax(0,23.75rem)_minmax(0,1fr)] gap-4">
              <section aria-labelledby="reports-heading" className="card px-1.5 pt-3.5 pb-1.5">
                <div className="flex items-baseline justify-between gap-3 px-3.5 pb-2">
                  <h2 id="reports-heading" className="font-heading text-body compact:text-title">
                    {t("company.reports.fromBots")}
                  </h2>
                  <span className="text-caption text-ink-3 tabular-nums compact:text-footnote">
                    {t("company.reports.count", { count: data.reports.length })}
                  </span>
                </div>
                {data.reports.length > 0 ? (
                  <ul className="flex flex-col gap-0.5">
                    {data.reports.map((report) => (
                      <ReportRow
                        key={report.id}
                        report={report}
                        bot={botsById.get(report.botId)}
                        wide
                        current={report.id === open}
                      />
                    ))}
                  </ul>
                ) : (
                  <EmptyState id="reports-empty" quiet className="py-6">
                    {t("company.reports.empty")}
                  </EmptyState>
                )}
              </section>
              <ReportArticle key={open} id={open} bots={botsById} />
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <WeekScorecard
            key={week}
            weeks={data.scorecards}
            start={week}
            voice={voice}
            wide={false}
          />
          <section aria-labelledby="reports-heading" className="space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 ps-1">
              <h2 id="reports-heading" className="min-w-0 flex-1 font-heading text-body">
                {t("company.reports.fromBots")}
              </h2>
              {picker}
            </div>
            {data.reports.length > 0 ? (
              <ul className="card py-0.5">
                {data.reports.map((report) => (
                  <ReportRow
                    key={report.id}
                    report={report}
                    bot={botsById.get(report.botId)}
                    wide={false}
                    current={false}
                  />
                ))}
              </ul>
            ) : (
              <EmptyState id="reports-empty">{t("company.reports.empty")}</EmptyState>
            )}
          </section>
        </div>
      )}
    </Page>
  );
}
