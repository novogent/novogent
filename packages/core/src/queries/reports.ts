import { companyMain } from "@novogent/api/schemas/bot-id";
import type { Bot } from "@novogent/api/schemas/bots";
import type {
  ReportKind,
  ReportSummary,
  ReportView,
  ScorecardLine,
} from "@novogent/api/schemas/reports";
import { joinList, useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import {
  type UseQueryResult,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useCallback, useMemo, useState } from "react";

import { dateFormat, scorecardShare, useGoalTicks, useReportTicks } from "../index.ts";
import { useApi } from "./api.ts";
import { NAMELESS_BOT } from "./bot-name.ts";
import { useCompanyZone } from "./clock.ts";
import { useGoalWords } from "./goals.ts";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
/** How many weeks a goal's line on the wide scorecard draws, the chosen one last. */
const TREND_WEEKS = 6;

/** Reads the reports again when a Bot publishes one, and the scorecards when a goal's value moves. */
export function useReportsLive(): void {
  const { client, orpc } = useApi();
  const queryClient = useQueryClient();
  const onChange = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: orpc.reports.key() });
  }, [queryClient, orpc]);
  useReportTicks({ client, onChange });
  useGoalTicks({ client, onChange });
}

/** Every report with the scorecards' weeks, the Bots by ID and the Bot whose voice reads aloud. */
export function useReports() {
  const { orpc } = useApi();
  const quiet = { meta: { ownErrorState: true } };
  const state = useQuery({ ...orpc.reports.state.queryOptions({ input: {} }), ...quiet });
  const list = useQuery({ ...orpc.bots.list.queryOptions(), ...quiet });
  const bots = list.data ?? [];
  const byId: ReadonlyMap<string, Bot> = new Map(bots.map((bot) => [bot.id, bot]));
  const reviewBot = state.data?.reviewBot;
  return { state, bots, byId, voice: reviewBot ? byId.get(reviewBot) : companyMain(bots) };
}

/** A report's and a week's words. `botName` names a Bot and `time` says a moment as the roster does. */
export function useReportText({
  botName,
  time,
}: {
  botName: (id: string | null) => string;
  time: (at: number, now: number) => string;
}) {
  const { t, i18n } = useTranslation();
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
      when: (report: ReportSummary) => time(report.at, Date.now()),
      /** Who wrote it and what it is, for a list row that shows the time on its own. */
      by: (report: ReportSummary) =>
        t("company.reports.by", { bot: botName(report.botId), kind: kind(report.kind) }),
      byline: (report: ReportSummary) =>
        t("company.reports.byline", {
          bot: botName(report.botId),
          kind: kind(report.kind),
          time: time(report.at, Date.now()),
        }),
    };
  }, [t, time, botName, language, zone]);
}

/**
 * Who writes the reviews: a field of the operating policy, so the owner's choice is in the change
 * log with its undo, and saving it moves the review routines to that Bot. The choice saves on its
 * own button, so looking through the list does not move the routines each step.
 */
export function useReviewBot({
  reviewBot,
  policyUpdatedAt,
  bots,
}: {
  reviewBot: string | null;
  policyUpdatedAt: number | null;
  bots: readonly Bot[];
}) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState(reviewBot);
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const owner = access.data?.superadmin === true;
  const save = useMutation({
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
        tell({ tone: "error", text: t("company.reports.reviews.notReached") });
      else if (botId)
        tell({
          text: t("company.reports.reviews.saved", {
            bot: bots.find((bot) => bot.id === botId)?.name ?? NAMELESS_BOT,
          }),
        });
      else tell({ text: t("company.reports.reviews.stopped") });
    },
    onError: (error) => {
      const code = error instanceof ORPCError ? error.code : null;
      if (code === "CONFLICT") {
        void queryClient.invalidateQueries({ queryKey: orpc.reports.key() });
        void queryClient.invalidateQueries({ queryKey: orpc.company.policy.queryKey() });
        tell({ tone: "error", text: t("company.policy.conflict") });
        return;
      }
      // The reviews act for the owner who chose the Bot, so this owner's own rights decide.
      const refused = code === "REVIEWS_NEED_RIGHTS";
      tell({
        tone: "error",
        text: t(`company.reports.reviews.${refused ? "needsRights" : "failed"}`),
      });
    },
  });
  return {
    draft,
    setDraft,
    owner,
    changed: owner && draft !== reviewBot,
    saving: save.isPending,
    save: () => save.mutate(draft),
  };
}

/** A scorecard line's numbers and what reading it aloud says, in the person's language. */
export function useScorecardWords() {
  const { t, i18n } = useTranslation();
  const words = useGoalWords();
  const language = i18n.resolvedLanguage ?? i18n.language;
  return useMemo(() => {
    const percent = new Intl.NumberFormat(language, { style: "percent", maximumFractionDigits: 0 });
    const amount = (line: ScorecardLine, value: number) => words.value(line, value);
    // Inside a sentence, "At least 20" starts small.
    const inside = (text: string) => text.charAt(0).toLocaleLowerCase(language) + text.slice(1);
    const spoken = (line: ScorecardLine) => {
      const target = inside(words.sentence(line));
      if (!line.thisWeek)
        return t("company.reports.scorecard.lineSaidNone", { goal: line.title, target });
      const value = amount(line, line.thisWeek.value);
      return line.lastWeek
        ? t("company.reports.scorecard.lineSaid", {
            goal: line.title,
            value,
            last: amount(line, line.lastWeek.value),
            target,
          })
        : t("company.reports.scorecard.lineSaidNoLast", { goal: line.title, value, target });
    };
    return {
      amount,
      good: words.sentence,
      progress: (line: ScorecardLine) => {
        const share = scorecardShare(line);
        return share === null
          ? null
          : t("company.reports.scorecard.progress", { percent: percent.format(share) });
      },
      said: (line: ScorecardLine) =>
        line.standing?.state ? `${spoken(line)} ${words.state(line.standing)}.` : spoken(line),
    };
  }, [t, words, language]);
}

export interface ScorecardWeek {
  weekStart: number;
  measured: number;
  goals: number;
}

/**
 * The weekly scorecard and the week it stands on: the newest, or the one that holds the moment
 * `start`. With `trends`, each goal's values of the last six weeks, oldest first. `week` names a
 * week's first day.
 */
export function useWeekScorecard({
  weeks,
  start,
  trends,
  week: weekName,
}: {
  weeks: readonly ScorecardWeek[];
  start: number | undefined;
  trends: boolean;
  week: (start: number) => string;
}) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const said = useScorecardWords();
  const [chosen, choose] = useState(start);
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
  const span = trends ? weeks.slice(index, index + TREND_WEEKS).reverse() : [];
  const cards = useQueries({
    queries: span.map((each) => ({
      ...orpc.reports.scorecard.queryOptions({ input: { weekStart: each.weekStart } }),
      meta: { ownErrorState: true },
    })),
  });
  const lines = card.data?.lines ?? [];
  const now = Date.now();
  const current = week && now >= week.weekStart && now < week.weekStart + WEEK_MS;
  return {
    week,
    choose,
    older: week ? weeks[index + 1] : undefined,
    newer: index > 0 ? weeks[index - 1] : undefined,
    card,
    lines,
    label: week
      ? current
        ? `${weekName(week.weekStart)} · ${t("company.reports.thisWeek")}`
        : weekName(week.weekStart)
      : "",
    measured: week
      ? t("company.reports.measured", { measured: week.measured, goals: week.goals })
      : "",
    /** The whole card as it is read aloud. */
    speech: lines.map(said.said).join("\n"),
    /** A goal's values over the drawn weeks; null until every week is read. */
    trend: (goalId: string): (number | null)[] | null =>
      trends && cards.every((each) => each.data)
        ? cards.map(
            (each) =>
              each.data?.lines.find((line) => line.goalId === goalId)?.thisWeek?.value ?? null,
          )
        : null,
  };
}

/** One goal of the week as its tile shows it: its value, or none, and how far it moved. */
export function useScoreLine(line: ScorecardLine) {
  const { t } = useTranslation();
  const words = useScorecardWords();
  const now = line.thisWeek?.value ?? null;
  const last = line.lastWeek?.value ?? null;
  const moved = now !== null && last !== null ? now - last : null;
  // A yes that became a no has no size to name; its value says it.
  const compares = line.kind !== "yesNo";
  const by = moved ? words.amount(line, Math.abs(moved)) : "";
  return {
    measured: now !== null,
    value: now === null ? t("company.reports.scorecard.notMeasured") : words.amount(line, now),
    /** `up` or `down` with how far; `none` when `text` says it alone; null with nothing to compare. */
    change:
      now === null
        ? last === null
          ? null
          : {
              way: "none" as const,
              text: t("company.reports.scorecard.lastWeek", {
                value: words.amount(line, last),
              }),
              said: null,
            }
        : moved === null || (moved !== 0 && !compares)
          ? null
          : moved === 0
            ? { way: "none" as const, text: t("company.reports.scorecard.same"), said: null }
            : {
                way: moved > 0 ? ("up" as const) : ("down" as const),
                text: by,
                said: t(
                  moved > 0 ? "company.reports.scorecard.up" : "company.reports.scorecard.down",
                  { value: by },
                ),
              },
    target:
      line.kind === null
        ? t("company.reports.scorecard.target", { value: words.good(line) })
        : words.good(line),
    progress: words.progress(line),
  };
}

/** The box a goal's line is drawn in. */
export const TREND_BOX = { width: 120, height: 34 } as const;

type Point = readonly [x: number, y: number];

/**
 * A goal's last weeks as a line in `TREND_BOX`, oldest first, with the point of the chosen week:
 * where it was measured, or the last known height when it was not. Null without a known value.
 */
export function trendShape(
  values: readonly (number | null)[],
): { points: Point[]; end: Point; dot: Point; measured: boolean } | null {
  const known = values.flatMap((value, at) => (value === null ? [] : [{ at, value }]));
  if (known.length === 0) return null;
  const low = Math.min(...known.map((each) => each.value));
  const high = Math.max(...known.map((each) => each.value));
  const step = values.length > 1 ? TREND_BOX.width / (values.length - 1) : 0;
  const points = known.map(({ at, value }): Point => [
    at * step,
    30 - ((value - low) / (high - low || 1)) * 26,
  ]);
  const end = points[points.length - 1] ?? [0, 0];
  const measured = values[values.length - 1] !== null;
  return { points, end, dot: measured ? end : [TREND_BOX.width, end[1]], measured };
}

/** The points of a line as an SVG polyline takes them. */
export const trendPoints = (list: readonly Point[]): string =>
  list.map(([x, y]) => `${x},${y.toFixed(1)}`).join(" ");

/** What a goal's line says to a screen reader: its known values, oldest first. */
export function useTrendLabel(): (
  line: ScorecardLine,
  values: readonly (number | null)[],
) => string {
  const { t, i18n } = useTranslation();
  const words = useScorecardWords();
  return (line, values) =>
    t("company.reports.scorecard.trend", {
      goal: line.title,
      count: values.length,
      values: joinList(
        values.flatMap((value) => (value === null ? [] : [words.amount(line, value)])),
        i18n.language,
      ),
    });
}

/** One report as its Bot wrote it, read again when it is published anew; a missing one says so. */
export function useReport(id: string): { report: UseQueryResult<ReportView>; missing: boolean } {
  const { orpc } = useApi();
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
