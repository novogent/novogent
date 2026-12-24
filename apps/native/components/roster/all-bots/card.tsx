import type { BudgetStanding, RosterFace, RosterRow } from "@novogent/core";
import type { BotSpend } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Icon } from "@novogent/ui-native/components/icon";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Text } from "@novogent/ui-native/components/text";
import { useLargeText } from "@novogent/ui-native/large-text";
import { Plus } from "lucide-react-native";
import { Children, type ReactNode, useState } from "react";
import { View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { BotFace } from "@/components/bot-face";
import { useMoney } from "@/components/company/budget";
import { MachineLabel, MachineStatus, type MachineText } from "@/components/roster/machines";
import { needKind, NeedTag, useRosterWords } from "@/components/roster/row";
import { go } from "@/lib/go";

/**
 * Cards of one height to a row, by the room there is: two on a phone, three from 544 points and
 * four from 720, and one under another at the largest text sizes.
 */
export function CardGrid({ children }: { children: ReactNode }) {
  const large = useLargeText();
  const [room, setRoom] = useState(0);
  const columns = room >= 720 ? 4 : room >= 544 ? 3 : large ? 1 : 2;
  const cards = Children.toArray(children);
  const rows = Array.from({ length: Math.ceil(cards.length / columns) }, (_, row) =>
    cards.slice(row * columns, (row + 1) * columns),
  );
  return (
    <View className="gap-3" onLayout={(event) => setRoom(event.nativeEvent.layout.width)}>
      {rows.map((row, index) => (
        <View key={index} className="flex-row gap-3">
          {Array.from({ length: columns }, (_, column) => (
            <View key={column} className="min-w-0 flex-1">
              {row[column]}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

type StateKey = `botState.${Exclude<RosterFace, "waiting">}` | "roster.filter.waiting";

/** The dot beside a state's word. */
export const STATE_DOT: Record<RosterFace, string> = {
  idle: "bg-ink-3",
  done: "bg-ink-3",
  thinking: "bg-success",
  working: "bg-success",
  waiting: "bg-warning",
  offline: "bg-ink-3",
};

/** A face's state on its card; waiting says only "Waiting", since the pill is narrow. */
const STATE_WORDS: Record<RosterFace, StateKey> = {
  idle: "botState.idle",
  done: "botState.done",
  thinking: "botState.thinking",
  working: "botState.working",
  waiting: "roster.filter.waiting",
  offline: "botState.offline",
};

/**
 * One Bot on the All Bots page: its live face and state, its name and role, and what it spent this
 * month against its own budget. On a phone the card opens the Bot's page; on an iPad it also says
 * what the Bot is doing, and pressing it chooses the Bot for the summary beside the cards.
 */
export function BotCard({
  row,
  machine,
  now,
  spend,
  selected = false,
  onSelect,
}: {
  row: RosterRow;
  machine: MachineText | undefined;
  now: number;
  spend: BotSpend;
  selected?: boolean;
  /** The iPad's choice; without it the card opens the Bot's page. */
  onSelect?: () => void;
}) {
  const { t } = useTranslation();
  const money = useMoney();
  const live = useLiveLine(row, now);
  const wide = onSelect !== undefined;
  const role = row.bot.description || (row.bot.isDefault ? t("bots.mainBot") : "");
  const says = wide && !(machine?.status && row.subtitle.kind === "unreachable");
  return (
    <Pressable
      fill
      testID={`bot-card-${row.id}`}
      accessibilityState={wide ? { selected } : undefined}
      accessibilityLabel={[
        row.bot.name,
        t(STATE_WORDS[row.face]),
        machine?.label,
        role,
        machine?.status,
        says && live.need ? t(`roster.tag.${needKind(live.need)}`) : null,
        says ? live.line : null,
        spend ? `${money(spend.spentCents)} ${t("bots.thisMonth")}` : null,
        spend?.rule && spend.share !== null
          ? t("bots.limitShare", {
              percent: Math.round(spend.share * 100),
              limit: money(spend.rule.limitCents),
            })
          : null,
      ]
        .filter(Boolean)
        .join(", ")}
      onPress={onSelect ?? (() => go(`/bots/${row.id}/about`))}
      className={`rounded-3xl border-2 bg-elevated p-3 shadow-card ${selected ? "border-ink" : "border-elevated"}`}
    >
      <View className="flex-row items-start justify-between gap-1.5">
        <BotFace botId={row.id} hue={hueForBot(row.bot)} size={wide ? 52 : 44} state={row.face} />
        <View className="min-h-6 shrink flex-row items-center gap-1.5 rounded-full bg-fill-1 px-2">
          <View className={`size-2 rounded-full ${STATE_DOT[row.face]}`} />
          <Text size="caption" strong numberOfLines={1} className="shrink">
            {t(STATE_WORDS[row.face])}
          </Text>
        </View>
      </View>
      <Text strong numberOfLines={1} className="mt-3">
        {row.bot.name}
      </Text>
      <MachineLabel machine={machine} />
      <Text size="footnote" tone="ink-2" numberOfLines={1}>
        {role}
      </Text>
      <MachineStatus machine={machine} />
      {says ? (
        <View className="mt-2 min-h-6 flex-row items-center gap-1.5">
          {live.need ? <NeedTag need={live.need} /> : null}
          <Text
            size="footnote"
            tone={live.live ? "ink" : "ink-2"}
            numberOfLines={1}
            className="flex-1"
          >
            {live.line}
          </Text>
        </View>
      ) : null}
      {spend === null ? null : (
        // The figures of one row stand on one line, however many lines the cards above them take.
        <View className={`mt-auto gap-2 ${wide ? "pt-3.5" : "pt-2.5"}`}>
          <View className="flex-row flex-wrap items-baseline gap-x-1">
            <SpendFigure spend={spend} />
            {wide && spend?.rule ? (
              <Text size="caption" tone="ink-3" className="tabular-nums">
                {t("bots.limit", { limit: money(spend.rule.limitCents) })}
              </Text>
            ) : null}
            <Text size="caption" tone="ink-3">
              {t("bots.thisMonth")}
            </Text>
          </View>
          {spend ? <SpendBar spend={spend} /> : null}
        </View>
      )}
    </Pressable>
  );
}

/** What the Bot is doing, what it waits for, or when its chat last moved and what was last said. */
function useLiveLine(row: RosterRow, now: number) {
  const words = useRosterWords();
  const { subtitle } = row;
  const need = subtitle.kind === "ask" ? subtitle.need : null;
  const live = subtitle.kind === "activity" || subtitle.kind === "elsewhere";
  const line = need
    ? (need.detail ?? words.need(need))
    : live || subtitle.kind === "unreachable"
      ? words.subtitle(subtitle)
      : [
          row.at !== null ? words.time(row.at, now) : null,
          subtitle.kind === "message" ? subtitle.text : null,
        ]
          .filter(Boolean)
          .join(" · ");
  return { need, live, line };
}

/** This month's spend, or its bone while the budgets load. */
function SpendFigure({ spend }: { spend: BudgetStanding | undefined }) {
  const money = useMoney();
  if (!spend) return <View className="h-4 w-12 self-center rounded-full bg-fill-2" />;
  return (
    <Text size="body" strong className="tabular-nums">
      {money(spend.spentCents)}
    </Text>
  );
}

/**
 * How much of its own monthly budget the Bot has spent, as a thin bar in the ink that turns amber
 * past the budget's warning share and red at its limit. A Bot without a budget of its own has none.
 */
export function SpendBar({ spend }: { spend: BudgetStanding }) {
  const { t } = useTranslation();
  const money = useMoney();
  if (!spend.rule || spend.share === null) return null;
  const percent = Math.round(spend.share * 100);
  const filled = Math.min(100, Math.max(percent > 0 ? 4 : 0, percent));
  const tone =
    spend.level === "reached" ? "bg-danger" : spend.level === "near" ? "bg-warning" : "bg-ink";
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.min(100, percent) }}
      accessibilityLabel={t("bots.limitShare", { percent, limit: money(spend.rule.limitCents) })}
      className="h-1 overflow-hidden rounded-full bg-line"
    >
      <View className={`h-full rounded-full ${tone}`} style={{ width: `${filled}%` }} />
    </View>
  );
}

/** The last card: a dashed outline around the lime "+", which makes a new Bot. */
export function NewBotCard() {
  const { t } = useTranslation();
  return (
    <Pressable
      fill
      testID="new-bot-card"
      accessibilityLabel={`${t("bots.newBot")}, ${t("bots.newBotText")}`}
      onPress={() => go("/bots/new")}
      className="rounded-3xl border-2 border-dashed border-line-strong p-3"
    >
      <View className="size-11 items-center justify-center rounded-full bg-highlight">
        <Icon icon={Plus} size={20} tone="highlight-ink" />
      </View>
      <Text strong className="mt-3">
        {t("bots.newBot")}
      </Text>
      <Text size="footnote" tone="ink-2">
        {t("bots.newBotText")}
      </Text>
    </Pressable>
  );
}

/** Bones in the cards' shape while the roster loads. */
export function CardSkeletons() {
  const { t } = useTranslation();
  return (
    <Animated.View
      entering={FadeIn.delay(120).duration(220)}
      accessible
      accessibilityLabel={t("roster.loading")}
      accessibilityState={{ busy: true }}
    >
      <CardGrid>
        {[0, 1, 2, 3].map((index) => (
          <View key={index} className="gap-2 rounded-3xl bg-elevated p-3.5">
            <View className="flex-row items-start justify-between">
              <View className="size-11 rounded-xl bg-fill-2" />
              <View className="h-6 w-16 rounded-full bg-fill-1" />
            </View>
            <View className="mt-2 h-3.5 w-20 rounded-full bg-fill-2" />
            <View className="h-2.5 w-24 rounded-full bg-fill-1" />
            <View className="mt-2 h-4 w-14 rounded-full bg-fill-2" />
          </View>
        ))}
      </CardGrid>
    </Animated.View>
  );
}
