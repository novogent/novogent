import type { Bot } from "@novogent/api/schemas/bots";
import type { BlockedCard } from "@novogent/api/schemas/hub";
import { goalTrend } from "@novogent/core";
import {
  atWork,
  botsAtWork,
  goalShare,
  type HubTally,
  useGoalNumber,
  useGoalsState,
  useHappened,
  type useHubBoard,
  useHubTally,
  useHubWaiting,
  workingCards,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { Tile } from "@novogent/ui-native/components/list";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { EmptyState, ListSkeleton, LoadError, Notice } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { ArrowUpRight, Info, Plus, Scale, SquareKanban } from "lucide-react-native";
import type { ReactNode } from "react";
import { View } from "react-native";

import { RequestCard } from "@/components/access/request-card";
import { BotFace } from "@/components/bot-face";
import { useWaitingEntries, WaitingBotLink } from "@/components/roster/waiting";
import { useRosterWords } from "@/components/roster/words";
import { useShell } from "@/components/shell/shell-context";
import { go, type Path } from "@/lib/go";

import { CardAnswer, useBlockedLine } from "./blocked-card";
import { decisionPath, EscalationCard, RowChevron, useDecisionWords } from "./decisions";
import { GoalNumbers } from "./goals";
import { ReviewCard } from "./review-card";
import { useBotNames } from "./rule-change";
import { OpensDisc } from "./summary";
import { TakeoverCard } from "./takeover-card";

type HubBoard = ReturnType<typeof useHubBoard>;

const goalPath = (id: string): Path => `/company/goals?goal=${encodeURIComponent(id)}`;
const reportPath = (id: string): Path => `/company/reports/${encodeURIComponent(id)}`;

function Section({
  testID,
  title,
  children,
}: {
  testID: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <View testID={testID} className="gap-2">
      <Text size="title" accessibilityRole="header" className="px-1">
        {title}
      </Text>
      {children}
    </View>
  );
}

/**
 * Waiting for you: each pending escalation and held draft, each Bot asking in its chat, each card a
 * Bot blocked on a person and each person asking to message a Bot. Each is answered where it shows
 * and leaves the list once answered; nothing shows while nothing waits.
 */
export function HubWaiting({ board }: { board: HubBoard }) {
  const { t } = useTranslation();
  const { roster, access } = useShell();
  const asks = useWaitingEntries(roster.waiting);
  const waiting = useHubWaiting({
    board,
    asks: asks.entries.length,
    access,
    loading: roster.status === "loading",
  });
  const { decisions, pending, blocked, busy, quiet, boardUnread, requestsUnread } = waiting;
  const botOf = (id: string | null) =>
    id ? roster.rows.find((row) => row.id === id)?.bot : undefined;
  if (waiting.settled) return null;

  return (
    <Section testID="hub-waiting" title={t("company.hub.waiting")}>
      {decisions.isError ? (
        <LoadError
          message={t("company.hub.waitingError")}
          onRetry={() => void decisions.refetch()}
        />
      ) : null}
      {boardUnread ? <Notice icon={Info}>{boardUnread}</Notice> : null}
      {requestsUnread ? <Notice icon={Info}>{requestsUnread}</Notice> : null}
      {busy && quiet ? (
        <ListSkeleton rows={2} />
      ) : quiet ? (
        decisions.isError || requestsUnread ? null : (
          <EmptyState title={t("company.hub.waitingEmpty")} />
        )
      ) : (
        <>
          {pending.map((view) => {
            const Kind =
              view.kind === "takeover"
                ? TakeoverCard
                : view.kind === "review"
                  ? ReviewCard
                  : EscalationCard;
            return <Kind key={view.id} decisionId={view.id} title={view.title} initial={view} />;
          })}
          {asks.entries.map((entry) => (
            <WaitingBotLink
              key={entry.card.ask.id}
              entry={entry}
              density="roomy"
              onAnswered={asks.answered}
            />
          ))}
          {blocked.map((card) => (
            <BlockedCardItem key={card.id} card={card} bot={botOf(card.botId)} />
          ))}
          {access.requests.map((request) => (
            <RequestCard
              key={`${request.botId}:${request.platform}:${request.requestId}`}
              request={request}
              access={access}
              density="roomy"
            />
          ))}
        </>
      )}
    </Section>
  );
}

/**
 * A card a Bot blocked on a person, with what it needs in the Bot's words. The answer goes on the
 * card as a comment in the person's name and the card goes back to its Bot.
 */
function BlockedCardItem({ card, bot }: { card: BlockedCard; bot: Bot | undefined }) {
  const line = useBlockedLine()(card, bot);
  return (
    <View
      testID={`hub-blocked-${card.id}`}
      className="gap-3 rounded-3xl bg-elevated p-4 shadow-card"
    >
      <View className="flex-row items-start gap-3">
        {bot ? (
          <BotFace botId={bot.id} hue={hueForBot(bot)} size={32} state="waiting" />
        ) : (
          <Tile icon={SquareKanban} />
        )}
        <View className="flex-1">
          <Text size="subhead" strong>
            {card.title}
          </Text>
          <Text size="footnote" tone="ink-2">
            {line}
          </Text>
        </View>
      </View>
      <CardAnswer card={card} bot={bot} />
    </View>
  );
}

/**
 * Now, on a phone: each Bot at work, with what it does and the board's cards it works on; each opens
 * its chat. It shows nothing while no Bot is at work.
 */
export function HubNow({ board }: { board: HubBoard }) {
  const { t } = useTranslation();
  const { roster } = useShell();
  const words = useRosterWords();
  const cards = workingCards(board);
  const rows = botsAtWork(board, roster.rows);
  if (roster.status === "ready" && rows.length === 0) return null;
  return (
    <Section testID="hub-now" title={t("company.hub.now")}>
      {roster.status === "loading" ? (
        <ListSkeleton rows={2} />
      ) : roster.status !== "ready" ? (
        <Notice icon={Info}>{t("company.hub.nowUnreachable")}</Notice>
      ) : (
        <View className="overflow-hidden rounded-3xl bg-elevated shadow-card">
          {rows.map((row, index) => {
            const doing = words.subtitle(row.subtitle);
            const lines = [
              doing,
              ...(cards.get(row.id) ?? [])
                .filter((card) => card.title && !doing.includes(card.title))
                .map((card) => t("company.hub.card.onBoard", { title: card.title })),
            ].filter(Boolean);
            return (
              <View key={row.id}>
                {index > 0 ? <View className="mx-4 h-px bg-line" /> : null}
                <Pressable
                  testID={`hub-now-${row.id}`}
                  accessibilityRole="link"
                  accessibilityLabel={[row.bot.name, ...lines].join(", ")}
                  onPress={() => go(`/bots/${row.id}`)}
                  className="min-h-15 flex-row items-center gap-3 px-4 py-2.5"
                >
                  <BotFace
                    botId={row.id}
                    hue={hueForBot(row.bot)}
                    size={36}
                    state={atWork(row) ? row.face : "working"}
                  />
                  <View className="flex-1">
                    <Text strong numberOfLines={1}>
                      {row.bot.name}
                    </Text>
                    {lines.map((line) => (
                      <Text key={line} size="footnote" tone="ink-2" numberOfLines={2}>
                        {line}
                      </Text>
                    ))}
                  </View>
                  <RowChevron />
                </Pressable>
              </View>
            );
          })}
        </View>
      )}
    </Section>
  );
}

/** How goals are going on a phone: each goal this week, last week and its target, opening it. */
export function HubGoing() {
  const { t } = useTranslation();
  const goals = useGoalsState();
  const list = goals.data?.goals ?? [];
  return (
    <Section testID="hub-going" title={t("company.hub.going")}>
      {goals.isPending ? (
        <ListSkeleton rows={2} />
      ) : goals.isError ? (
        <LoadError message={t("company.hub.goingError")} onRetry={() => void goals.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState title={t("company.hub.goingEmpty")} action={<FirstGoal />} />
      ) : (
        list.map((goal) => (
          <Pressable
            key={goal.id}
            testID={`hub-goal-${goal.id}`}
            accessibilityRole="link"
            onPress={() => go(goalPath(goal.id))}
            className="rounded-3xl bg-elevated shadow-card"
          >
            <View className="flex-row items-start gap-3 px-4 pt-3.5">
              <View className="flex-1">
                <Text strong>{goal.title}</Text>
                {goal.sourceFile ? (
                  <Text size="footnote" tone="ink-2" numberOfLines={1}>
                    {t("company.goals.from", { file: goal.sourceFile })}
                  </Text>
                ) : null}
              </View>
              <RowChevron />
            </View>
            <GoalNumbers goal={goal} />
          </Pressable>
        ))
      )}
    </Section>
  );
}

function FirstGoal() {
  const { t } = useTranslation();
  return (
    <Button
      testID="hub-first-goal"
      variant="primary"
      icon={Plus}
      onPress={() => go("/company/goals?add=true")}
    >
      {t("company.hub.firstGoal")}
    </Button>
  );
}

/**
 * Goals on an iPad: how many rose since last week, then each goal's value against its target as a
 * bar, opening it on the Goals page; with no goal yet, the way to set the first.
 */
export function HubGoals() {
  const { t } = useTranslation();
  const number = useGoalNumber();
  const goals = useGoalsState();
  const list = goals.data?.goals ?? [];
  const rising = list.filter((goal) => goalTrend(goal) === "up").length;
  return (
    <View testID="hub-going" className="grow rounded-3xl bg-elevated px-4.5 pt-4 pb-4 shadow-card">
      <Pressable
        accessibilityRole="link"
        onPress={() => go("/company/goals")}
        className="mb-2 min-h-11 flex-row items-center gap-2.5"
      >
        <Text size="title" className="flex-1">
          {t("company.goalsRow")}
        </Text>
        {rising > 0 ? (
          <View className="flex-row items-center gap-1">
            <Icon icon={ArrowUpRight} size={14} />
            <Text size="footnote" tone="ink-2">
              {t("company.hub.goalsRising", { count: rising })}
            </Text>
          </View>
        ) : null}
        <OpensDisc />
      </Pressable>
      {goals.isPending ? (
        <View className="h-16 rounded-xl bg-fill-1" />
      ) : goals.isError ? (
        <Text size="footnote" tone="ink-2">
          {t("company.hub.goingError")}
        </Text>
      ) : list.length === 0 ? (
        <View className="items-start gap-2.5">
          <Text size="footnote" tone="ink-2">
            {t("company.hub.goingEmpty")}
          </Text>
          <FirstGoal />
        </View>
      ) : (
        list.map((goal) => {
          const value = goal.thisWeek?.value ?? null;
          const share = goalShare(goal);
          const percent = Math.round((share ?? 0) * 100);
          return (
            <Pressable
              key={goal.id}
              testID={`hub-goal-${goal.id}`}
              accessibilityRole="link"
              onPress={() => go(goalPath(goal.id))}
              className="min-h-11 justify-center gap-1.5 py-1"
            >
              <View className="flex-row flex-wrap items-baseline gap-x-2">
                <Text size="subhead" className="shrink grow">
                  {goal.title}
                </Text>
                <Text size="footnote" tone="ink-2" className="tabular-nums">
                  {t("company.goalValue", {
                    value: value === null ? t("company.goals.notRead") : number(value),
                    target: number(goal.target),
                    unit: goal.unit,
                  })}
                </Text>
                {share === null ? null : (
                  <Text size="subhead" strong className="tabular-nums">
                    {t("company.budget.percent", { percent })}
                  </Text>
                )}
              </View>
              <View className="h-1 overflow-hidden rounded-full bg-line">
                <View
                  className="h-full rounded-full bg-ink"
                  style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
                />
              </View>
            </Pressable>
          );
        })
      )}
    </View>
  );
}

const TALLY_DOT: Record<HubTally, string> = {
  working: "bg-success",
  waiting: "bg-warning",
  idle: "border-[1.5px] border-ink-2",
  offline: "bg-ink-3",
};

/** How many Bots work, wait for the person and idle, then each at work, which opens its chat. */
function BotsNow({ board }: { board: HubBoard }) {
  const { t } = useTranslation();
  const { roster } = useShell();
  const words = useRosterWords();
  const cards = workingCards(board);
  const rows = botsAtWork(board, roster.rows);
  const tally = useHubTally(board, roster.rows);
  return (
    <View testID="hub-now">
      <Text size="title" accessibilityRole="header" className="px-2.5 pb-2">
        {t("company.hub.botsNow")}
      </Text>
      {roster.status === "loading" ? (
        <View className="mx-2.5 my-2 h-10 rounded-xl bg-fill-1" />
      ) : roster.status !== "ready" ? (
        <Note>{t("company.hub.nowUnreachable")}</Note>
      ) : (
        <>
          <View className="mb-2 flex-row gap-1.5 px-1">
            {tally.map(({ kind, count }) => (
              <View key={kind} accessible className="flex-1 rounded-xl bg-fill-1 px-2.5 py-2">
                <View className="flex-row items-center gap-1.5">
                  <View className={`size-2 rounded-full ${TALLY_DOT[kind]}`} />
                  <Text size="headline" className="tabular-nums">
                    {count}
                  </Text>
                </View>
                <Text size="footnote" tone="ink-2">
                  {t(`company.hub.tally.${kind}`, { count })}
                </Text>
              </View>
            ))}
          </View>
          {rows.length === 0 ? <Note>{t("company.hub.nowEmpty")}</Note> : null}
          {rows.map((row) => {
            const card = cards.get(row.id)?.[0];
            const doing =
              card && !atWork(row)
                ? t("company.hub.card.onBoard", { title: card.title })
                : words.subtitle(row.subtitle);
            return (
              <Pressable
                key={row.id}
                testID={`hub-now-${row.id}`}
                accessibilityRole="link"
                accessibilityLabel={`${row.bot.name}, ${doing}`}
                onPress={() => go(`/bots/${row.id}`)}
                className="min-h-14 flex-row items-center gap-3 px-2.5 py-1"
              >
                <BotFace
                  botId={row.id}
                  hue={hueForBot(row.bot)}
                  size={36}
                  state={atWork(row) ? row.face : "working"}
                />
                <View className="flex-1">
                  <Text size="title" numberOfLines={1}>
                    {row.bot.name}
                  </Text>
                  <Text size="footnote" tone="ink-2" numberOfLines={2}>
                    {doing}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </>
      )}
    </View>
  );
}

function Note({ children }: { children: string }) {
  return (
    <Text size="footnote" tone="ink-2" className="px-2.5 py-2">
      {children}
    </Text>
  );
}

/**
 * The side card of an iPad's Company page: where the Bots stand and which of them work now, then the
 * latest decisions made and reports published, each opening its page.
 */
export function HubAside({ board }: { board: HubBoard }) {
  const { t } = useTranslation();
  const { roster } = useShell();
  const words = useDecisionWords();
  const { busy, unread, lines } = useHappened(useBotNames(), useRosterWords().time);
  return (
    <View
      accessibilityLabel={t("company.hub.happening")}
      className="grow rounded-3xl bg-elevated px-2 pt-4 pb-2 shadow-card"
    >
      <BotsNow board={board} />
      <View className="mx-2.5 mt-2 mb-3 h-px bg-line" />
      <Text size="title" accessibilityRole="header" className="px-2.5 pb-1">
        {t("company.hub.recent")}
      </Text>
      {busy ? (
        <View className="mx-2.5 my-2 h-24 rounded-xl bg-fill-1" />
      ) : lines.length === 0 ? (
        <Note>{t(unread ? "company.hub.recentError" : "company.hub.recentEmpty")}</Note>
      ) : (
        lines.map((line) => {
          const bot = roster.rows.find((row) => row.id === line.botId)?.bot;
          const title = line.kind === "decision" ? words.title(line.view) : line.report.title;
          return (
            <Pressable
              key={line.key}
              accessibilityRole="link"
              accessibilityLabel={`${title}, ${line.meta}`}
              onPress={() =>
                go(
                  line.kind === "decision"
                    ? decisionPath(line.view.id)
                    : reportPath(line.report.id),
                )
              }
              className="min-h-12.5 flex-row items-center gap-3 px-2.5 py-1"
            >
              {line.botId ? (
                <BotFace botId={line.botId} hue={bot ? hueForBot(bot) : undefined} size={28} />
              ) : (
                <View className="size-7 items-center justify-center rounded-full bg-fill-1">
                  <Icon icon={Scale} size={14} tone="ink-2" />
                </View>
              )}
              <View className="flex-1">
                <Text size="subhead" numberOfLines={2}>
                  {title}
                </Text>
                <Text size="footnote" tone="ink-3" numberOfLines={1}>
                  {line.meta}
                </Text>
              </View>
            </Pressable>
          );
        })
      )}
    </View>
  );
}
