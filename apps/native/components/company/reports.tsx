import type { Bot } from "@novogent/api/schemas/bots";
import type { ReportSummary, ReportView, ScorecardLine } from "@novogent/api/schemas/reports";
import { openingLine } from "@novogent/core";
import {
  type ScorecardWeek,
  TREND_BOX,
  trendPoints,
  trendShape,
  useAccessStatus,
  useReport,
  useReports,
  useReportsLive,
  useReportText,
  useReviewBot,
  useScoreLine,
  useTrendLabel,
  useWeekScorecard,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { Card } from "@novogent/ui-native/components/list";
import { Page } from "@novogent/ui-native/components/page";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Select } from "@novogent/ui-native/components/select";
import { EmptyState, ListSkeleton, Loaded, LoadError } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { ArrowDown, ArrowUp, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react-native";
import { useState } from "react";
import { I18nManager, View } from "react-native";
import Svg, { Polyline } from "react-native-svg";
import { useCSSVariable } from "uniwind";

import { BotFace } from "@/components/bot-face";
import { useBotOptions } from "@/components/bot-options";
import { Markdown } from "@/components/chat/markdown";
import { CompanyCardLink } from "@/components/company/card-link";
import { useBotNames } from "@/components/company/rule-change";
import { useRosterWords } from "@/components/roster/words";
import { useShell } from "@/components/shell/shell-context";
import { ReadAloudButton } from "@/components/voice/read-aloud";
import { useRoomy } from "@/lib/device";
import { back, go } from "@/lib/go";

/** A report's and a week's words in the person's language. */
export const useReportWords = () =>
  useReportText({ botName: useBotNames(), time: useRosterWords().time });

/** A Bot's face in its own hue, or an empty dot for a Bot the company no longer has. */
function ReportFace({ bot, size }: { bot: Bot | undefined; size: number }) {
  return bot ? (
    <BotFace botId={bot.id} hue={hueForBot(bot)} size={size} />
  ) : (
    <View className="rounded-full bg-fill-2" style={{ width: size, height: size }} />
  );
}

/** Who writes the reviews. The owner picks a Bot, or nobody, and the choice saves on its button. */
function ReviewBotPicker({
  reviewBot,
  policyUpdatedAt,
  bots,
}: {
  reviewBot: string | null;
  policyUpdatedAt: number | null;
  bots: readonly Bot[];
}) {
  const { t } = useTranslation();
  const review = useReviewBot({ reviewBot, policyUpdatedAt, bots });
  const options = useBotOptions(bots);
  const { draft } = review;
  const chosen = bots.find((bot) => bot.id === draft);
  const none = t("company.reports.reviews.none");
  const label = t("company.reports.reviews.by");
  const name = draft === null ? none : (chosen?.name ?? draft);
  const words = (
    <>
      {chosen ? <ReportFace bot={chosen} size={24} /> : null}
      <Text size="footnote" tone="ink-2">
        {label}
      </Text>
      <Text size="footnote" strong numberOfLines={1} className="shrink">
        {name}
      </Text>
    </>
  );
  const box = "min-h-11 shrink flex-row items-center gap-1.5";
  if (!review.owner)
    return (
      <View accessible className={box}>
        {words}
      </View>
    );
  return (
    <View className="shrink flex-row flex-wrap items-center gap-2">
      <Select
        label={label}
        value={draft ?? ""}
        disabled={review.saving}
        options={[
          { value: "", label: none },
          ...(draft !== null && !chosen ? [{ value: draft, label: draft }] : []),
          ...options,
        ]}
        onChange={(next) => review.setDraft(next || null)}
        trigger={(open) => (
          <Pressable
            testID="review-bot"
            accessibilityRole="combobox"
            accessibilityLabel={label}
            accessibilityValue={{ text: name }}
            disabled={review.saving}
            onPress={open}
            className={box}
          >
            {words}
            <Icon icon={ChevronDown} size={14} tone="ink-3" />
          </Pressable>
        )}
      />
      {review.changed ? (
        <Button
          testID="save-review-bot"
          size="sm"
          variant="primary"
          busy={review.saving}
          onPress={review.save}
        >
          {t("company.reports.reviews.save")}
        </Button>
      ) : null}
    </View>
  );
}

/**
 * The weekly scorecard: one tile per goal with its value that week and how it moved since the week
 * before, read aloud in the review Bot's voice. On a phone a card stepping through the weeks; on an
 * iPad a row of tiles with each goal's last six weeks drawn, and the earlier weeks in a list.
 */
function WeekScorecard({
  weeks,
  start,
  voice,
  wide,
}: {
  weeks: readonly ScorecardWeek[];
  /** A moment in the week to open on; the newest week without one. */
  start: number | undefined;
  voice: Bot | undefined;
  wide: boolean;
}) {
  const { t } = useTranslation();
  const words = useReportWords();
  const score = useWeekScorecard({ weeks, start, trends: wide, week: words.week });
  const { week, choose, older, newer, card, lines, label, measured } = score;
  const title = t("company.reports.scorecard.title");
  const empty = (
    <Text testID="scorecard-empty" size="subhead" tone="ink-2">
      {t("company.reports.scorecard.empty")}
    </Text>
  );
  const heading = (
    <Text size="title" accessibilityRole="header">
      {title}
    </Text>
  );
  if (!week)
    return (
      <Card className="gap-1.5 px-4 pt-3.5 pb-4">
        {heading}
        {empty}
      </Card>
    );

  const listen =
    voice && lines.length > 0 ? (
      <ReadAloudButton
        look={wide ? "pill" : "disc"}
        botId={voice.id}
        name={voice.name}
        id={`scorecard-${week.weekStart}`}
        text={score.speech}
      />
    ) : null;
  const tiles = (
    <Loaded query={card} failed={t("company.reports.loadError")} rows={1}>
      {() =>
        lines.length === 0 ? (
          empty
        ) : (
          <View className={`flex-row flex-wrap ${wide ? "gap-3" : "gap-2"}`}>
            {lines.map((line) => (
              <ScoreTile
                key={line.goalId}
                line={line}
                trend={wide ? score.trend(line.goalId) : undefined}
              />
            ))}
          </View>
        )
      }
    </Loaded>
  );

  if (wide)
    return (
      <View testID="scorecard" className="gap-3">
        <View className="flex-row flex-wrap items-center gap-x-3 gap-y-1 px-1">
          {heading}
          <Text
            size="footnote"
            tone="ink-2"
            accessibilityLiveRegion="polite"
            className="min-w-40 flex-1"
          >
            {`${label} · ${measured}`}
          </Text>
          {weeks.length > 1 ? (
            <Select
              label={t("company.reports.earlier")}
              value={String(week.weekStart)}
              options={weeks.map((each) => ({
                value: String(each.weekStart),
                label: words.week(each.weekStart),
              }))}
              onChange={(value) => choose(Number(value))}
              trigger={(open) => (
                <Button testID="earlier-scorecards" variant="quiet" size="sm" onPress={open}>
                  {t("company.reports.earlier")}
                </Button>
              )}
            />
          ) : null}
          {listen}
        </View>
        {tiles}
      </View>
    );

  const rtl = I18nManager.isRTL;
  return (
    <Card className="gap-3 ps-4 pe-3.5 pt-3.5 pb-2">
      <View testID="scorecard" className="flex-row items-center gap-1.5">
        <View className="flex-1">
          {heading}
          <Text size="footnote" tone="ink-2" accessibilityLiveRegion="polite">
            {label}
          </Text>
        </View>
        <IconButton
          testID="previous-week"
          variant="filled"
          icon={rtl ? ChevronRight : ChevronLeft}
          label={t("company.reports.previousWeek")}
          disabled={!older}
          onPress={() => older && choose(older.weekStart)}
        />
        <IconButton
          testID="next-week"
          variant="filled"
          icon={rtl ? ChevronLeft : ChevronRight}
          label={t("company.reports.nextWeek")}
          disabled={!newer}
          onPress={() => newer && choose(newer.weekStart)}
        />
      </View>
      {tiles}
      <View className="min-h-11 flex-row flex-wrap items-center gap-2">
        <Text size="caption" tone="ink-3" className="min-w-24 flex-1">
          {measured}
        </Text>
        {listen}
      </View>
    </Card>
  );
}

/**
 * One goal of the week, read as one sentence: its value, how far it moved since the week before
 * and how much of the target it reached. With `trend` it also shows the target and its last weeks.
 */
function ScoreTile({
  line,
  trend,
}: {
  line: ScorecardLine;
  /** The last weeks' values, null while they load; left out where no line is drawn. */
  trend?: (number | null)[] | null;
}) {
  const { measured, value, change, target, progress } = useScoreLine(line);
  const trendLabel = useTrendLabel();
  const wide = trend !== undefined;
  const drawn = trend && trend.some((each) => each !== null) ? trendLabel(line, trend) : null;
  return (
    <View
      testID={`scorecard-line-${line.goalId}`}
      accessible
      accessibilityLabel={[
        line.title,
        value,
        change ? (change.said ?? change.text) : null,
        target,
        progress,
        drawn,
      ]
        .filter(Boolean)
        .join(", ")}
      className={`grow gap-0.5 ${
        wide
          ? "min-w-44 basis-1/4 rounded-2xl bg-elevated px-4 py-3.5 shadow-card"
          : "min-w-25 basis-1/4 rounded-xl bg-fill-1 px-3 py-2.5"
      }`}
    >
      <Text size={wide ? "footnote" : "caption"} tone="ink-2" numberOfLines={2}>
        {line.title}
      </Text>
      <Text
        size={!measured ? "title" : wide ? "large" : "headline"}
        tone={measured ? "ink" : "ink-2"}
        className="tabular-nums"
      >
        {value}
      </Text>
      <View className="flex-row flex-wrap items-center gap-x-1">
        {change?.way === "up" ? <Icon icon={ArrowUp} size={13} tone="ink-2" /> : null}
        {change?.way === "down" ? <Icon icon={ArrowDown} size={13} tone="ink-2" /> : null}
        <Text size="caption" tone="ink-2" className="flex-1 tabular-nums">
          {change?.text ?? ""}
        </Text>
        {wide ? (
          <Text size="caption" tone="ink-3" className="tabular-nums">
            {target}
          </Text>
        ) : null}
      </View>
      {wide ? <Trend values={trend} /> : null}
    </View>
  );
}

/**
 * A goal's last weeks as a line, oldest first, with a dot on the chosen week: solid when it was
 * measured, hollow at the end of a dashed line when it was not. Its tile says the values.
 */
function Trend({ values }: { values: (number | null)[] | null | undefined }) {
  const ink = String(useCSSVariable("--color-data-1"));
  const faint = String(useCSSVariable("--color-ink-3"));
  const shape = values ? trendShape(values) : null;
  if (!shape) return <View className="mt-2.5 h-8.5" />;
  const { points, end, dot, measured } = shape;
  return (
    // Weeks run from the left in every language, as the web draws them.
    <View className="mt-2.5 h-8.5" style={{ direction: "ltr" }}>
      <Svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${TREND_BOX.width} ${TREND_BOX.height}`}
        preserveAspectRatio="none"
      >
        {points.length > 1 ? (
          <Polyline
            points={trendPoints(points)}
            fill="none"
            stroke={ink}
            strokeWidth={1.8}
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        ) : null}
        {measured ? null : (
          <Polyline
            points={trendPoints([end, dot])}
            fill="none"
            stroke={faint}
            strokeWidth={1.5}
            strokeDasharray="3 4"
            vectorEffect="non-scaling-stroke"
          />
        )}
      </Svg>
      <View
        className={`absolute size-2 rounded-full border-[1.5px] ${measured ? "" : "border-ink-3 bg-elevated"}`}
        style={{
          start: `${(dot[0] / TREND_BOX.width) * 100}%`,
          top: `${(dot[1] / TREND_BOX.height) * 100}%`,
          marginStart: -4,
          marginTop: -4,
          ...(measured ? { backgroundColor: ink, borderColor: ink } : null),
        }}
      />
    </View>
  );
}

/** One published report in the list: its Bot, title and time, and on a phone its first words. */
function ReportRow({
  report,
  bot,
  current,
  onPress,
}: {
  report: ReportSummary;
  bot: Bot | undefined;
  /** Whether it stands open beside the list; undefined where it opens on its own page. */
  current: boolean | undefined;
  onPress: () => void;
}) {
  const words = useReportWords();
  const beside = current !== undefined;
  const opening = beside ? "" : openingLine(report.opening);
  return (
    <Pressable
      testID={`report-${report.id}`}
      accessibilityLabel={[report.title, words.by(report), words.when(report), opening]
        .filter(Boolean)
        .join(", ")}
      accessibilityState={beside ? { selected: current } : undefined}
      onPress={onPress}
      className={`flex-row gap-3 py-3 ${
        beside
          ? `mx-1.5 items-center rounded-2xl px-2.5 ${current ? "bg-fill-1" : ""}`
          : "items-start px-4"
      }`}
    >
      <ReportFace bot={bot} size={beside ? 36 : 40} />
      <View className="flex-1 gap-0.5">
        <View className="flex-row items-baseline gap-2">
          <Text size="subhead" strong numberOfLines={beside ? 1 : 2} className="flex-1">
            {report.title}
          </Text>
          <Text size="caption" tone="ink-3" className="tabular-nums">
            {words.when(report)}
          </Text>
        </View>
        <Text size="caption" tone="ink-3" numberOfLines={1}>
          {words.by(report)}
        </Text>
        {opening ? (
          <Text size="footnote" tone="ink-2" numberOfLines={1}>
            {opening}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

/** A report's author, reading it aloud in that Bot's voice, its text and the card it is about. */
function ReportBody({
  view,
  bot,
  titled,
}: {
  view: ReportView;
  bot: Bot | undefined;
  /** Shows the title and byline, where no page's title does. */
  titled: boolean;
}) {
  const words = useReportWords();
  const name = words.botName(view.botId);
  return (
    <Card className={titled ? "gap-4.5 px-6 pt-5 pb-6" : "gap-3.5 px-4 pt-4 pb-5"}>
      <View className="min-h-11 flex-row flex-wrap items-center gap-x-3.5 gap-y-3">
        <Pressable
          testID="report-author"
          accessibilityRole="link"
          accessibilityLabel={name}
          onPress={() => go(`/bots/${view.botId}`)}
          className="min-h-11 min-w-11 items-center justify-center"
        >
          <ReportFace bot={bot} size={titled ? 48 : 40} />
        </Pressable>
        {titled ? (
          <View className="min-w-56 flex-1 gap-0.5">
            <Text size="headline" accessibilityRole="header">
              {view.title}
            </Text>
            <Text size="footnote" tone="ink-2">
              {words.byline(view)}
            </Text>
          </View>
        ) : (
          <View className="flex-1" />
        )}
        {bot ? (
          <ReadAloudButton
            look="main"
            botId={bot.id}
            name={name}
            id={`report-${view.id}`}
            text={view.body}
          />
        ) : null}
      </View>
      <View testID="report-body" className="gap-4 border-t border-line pt-3.5">
        <Markdown text={view.body} />
        {view.cardId ? <CompanyCardLink cardId={view.cardId} /> : null}
      </View>
    </Card>
  );
}

function ReportState({
  id,
  bots,
  titled,
}: {
  id: string;
  bots: ReadonlyMap<string, Bot>;
  titled: boolean;
}) {
  const { t } = useTranslation();
  const { report, missing } = useReport(id);
  if (missing) return <EmptyState title={t("company.reports.notFound")} />;
  if (report.data)
    return <ReportBody view={report.data} bot={bots.get(report.data.botId)} titled={titled} />;
  if (report.isError)
    return (
      <LoadError message={t("company.reports.loadError")} onRetry={() => void report.refetch()} />
    );
  return <ListSkeleton rows={4} />;
}

/** One report on a page of its own, as its Bot wrote it. */
export function ReportScreen({ reportId }: { reportId: string }) {
  const { t } = useTranslation();
  useReportsLive();
  const words = useReportWords();
  const { byId } = useReports();
  const view = useReport(reportId).report.data;
  return (
    <Page
      title={view?.title ?? t("company.reports.title")}
      intro={view ? words.byline(view) : undefined}
      onBack={() => back("/company/reports")}
    >
      <ReportState id={reportId} bots={byId} titled={false} />
    </Page>
  );
}

/**
 * Reports (ADR-024): the weekly scorecard composed from the goals, who writes the reviews, and
 * every report the Bots published, newest first. Where the screen has room the list stands beside
 * the open report, the newest until one is picked; elsewhere a report opens on its own page.
 */
export function ReportsScreen({
  reportId,
  week,
}: {
  /** The report open beside the list; null for the newest. */
  reportId: string | null;
  /** A moment in the week the scorecard opens on. */
  week?: number;
}) {
  const { t } = useTranslation();
  const { wide } = useShell();
  const split = useRoomy();
  const { owner } = useAccessStatus();
  useReportsLive();
  const { state, bots, byId, voice } = useReports();
  const [picked, setPicked] = useState(reportId);
  return (
    <Page
      title={t("company.reports.title")}
      intro={t("company.reports.intro")}
      onBack={() => back("/company")}
      full={split}
    >
      <Loaded query={state} failed={t("company.reports.loadError")} rows={4}>
        {(data) => {
          const open = picked ?? data.reports[0]?.id ?? null;
          const list = (
            <View className="gap-1.5">
              <View className="flex-row flex-wrap items-center justify-between gap-x-3 px-1">
                <View className="flex-row items-baseline gap-2">
                  <Text size="title" accessibilityRole="header">
                    {t("company.reports.fromBots")}
                  </Text>
                  {wide && data.reports.length > 0 ? (
                    <Text size="caption" tone="ink-3" className="tabular-nums">
                      {t("company.reports.count", { count: data.reports.length })}
                    </Text>
                  ) : null}
                </View>
                {/* The saved choice is the picker's start, so a change saved anywhere resets it. */}
                <ReviewBotPicker
                  key={data.policyUpdatedAt ?? "defaults"}
                  policyUpdatedAt={data.policyUpdatedAt}
                  reviewBot={data.reviewBot}
                  bots={bots}
                />
              </View>
              {data.reports.length > 0 ? (
                <Card>
                  {data.reports.map((report, index) => (
                    <View key={report.id}>
                      {index > 0 && !split ? <View className="ms-17 me-4 h-px bg-line" /> : null}
                      <ReportRow
                        report={report}
                        bot={byId.get(report.botId)}
                        current={split ? report.id === open : undefined}
                        onPress={() =>
                          split
                            ? setPicked(report.id)
                            : go(`/company/reports/${encodeURIComponent(report.id)}`)
                        }
                      />
                    </View>
                  ))}
                </Card>
              ) : (
                <EmptyState
                  title={t(owner ? "company.reports.empty" : "company.reports.emptyMember")}
                />
              )}
            </View>
          );
          return (
            <View className="gap-4">
              <WeekScorecard
                key={week}
                weeks={data.scorecards}
                start={week}
                voice={voice}
                wide={wide}
              />
              {split && open !== null ? (
                <View className="flex-row items-start gap-4">
                  <View className="w-95">{list}</View>
                  <View className="flex-1">
                    <ReportState key={open} id={open} bots={byId} titled />
                  </View>
                </View>
              ) : (
                list
              )}
            </View>
          );
        }}
      </Loaded>
    </Page>
  );
}
