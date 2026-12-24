import { fallbackToolTitle, type RosterRow, routineKey, toolFamilyKey } from "@novogent/core";
import { type BotSpend, useApi, useBotNow, useRoutineWords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { Text } from "@novogent/ui-native/components/text";
import { useQuery } from "@tanstack/react-query";
import { AlarmClock, X } from "lucide-react-native";
import type { ReactNode } from "react";
import { ScrollView, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BotFace } from "@/components/bot-face";
import { useMoney } from "@/components/company/budget";
import { MachineLabel, MachineStatus, type MachineText } from "@/components/roster/machines";
import { NeedTag, useRosterWords } from "@/components/roster/row";
import { useShell } from "@/components/shell/shell-context";
import { go } from "@/lib/go";

import { SpendBar, STATE_DOT } from "./card";

/**
 * The iPad's summary of the chosen Bot beside the cards: its face, name, role, section and state,
 * what it is doing now, its routines, the tool families it has on, and this month's spend against
 * its own budget and as a share of the company's, with Chat and Details at the foot.
 */
export function BotSummary({
  row,
  machine,
  section,
  now,
  spend,
  companyCents,
  onClose,
}: {
  row: RosterRow;
  machine: MachineText | undefined;
  section: string | null;
  now: number;
  /** Undefined while the budgets load and null when they cannot be read. */
  spend: BotSpend;
  companyCents: number | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const words = useRosterWords();
  const insets = useSafeAreaInsets();
  const role = row.bot.description || (row.bot.isDefault ? t("bots.mainBot") : "");
  const about = [role, section].filter(Boolean).join(" · ");
  const status = [
    t(`botState.${row.face}`),
    row.at !== null && row.face !== "offline" ? words.time(row.at, now) : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <Animated.View
      testID="bot-summary"
      entering={FadeIn.duration(180)}
      accessibilityLabel={t("bots.summary.label", { name: machine?.botName ?? row.bot.name })}
      style={{ marginTop: insets.top + 8, marginBottom: insets.bottom + 8 }}
      className="me-2 w-95 overflow-hidden rounded-2xl bg-elevated shadow-card"
    >
      <ScrollView className="flex-1" contentContainerStyle={{ padding: 20, gap: 18 }}>
        <View className="flex-row items-center gap-3.5">
          <BotFace botId={row.id} hue={hueForBot(row.bot)} size={64} state={row.face} />
          <View className="min-w-0 flex-1">
            <Text size="headline" accessibilityRole="header" numberOfLines={1}>
              {row.bot.name}
            </Text>
            <MachineLabel machine={machine} />
            <MachineStatus machine={machine} />
            {about ? (
              <Text size="footnote" tone="ink-2" numberOfLines={1}>
                {about}
              </Text>
            ) : null}
            <View className="mt-0.5 flex-row items-center gap-1.5">
              <View className={`size-2 rounded-full ${STATE_DOT[row.face]}`} />
              <Text size="footnote" numberOfLines={1} className="shrink">
                {status}
              </Text>
            </View>
          </View>
          <View className="self-start">
            <IconButton
              testID="bot-summary-close"
              icon={X}
              variant="soft"
              label={t("bots.summary.close")}
              onPress={onClose}
            />
          </View>
        </View>
        <NowCard row={row} now={now} />
        {row.can.assign ? <Routines botId={row.id} /> : null}
        {row.can.manage ? <Abilities botId={row.id} /> : null}
        {spend === null ? null : <Month spend={spend} companyCents={companyCents} />}
      </ScrollView>
      <View className="flex-row gap-2 px-5 pb-5">
        {row.can.message ? (
          <View className="flex-1">
            <Button variant="primary" size="lg" onPress={() => go(`/bots/${row.id}`)}>
              {t("botPage.chat")}
            </Button>
          </View>
        ) : null}
        <Button size="lg" onPress={() => go(`/bots/${row.id}/about`)}>
          {t("bots.summary.details")}
        </Button>
      </View>
    </Animated.View>
  );
}

/**
 * What the Bot is doing now: what its chat waits for behind the lime tag, with a way to answer in
 * For you; its running step; its work elsewhere, a board task with its steps; or when it last moved.
 */
function NowCard({ row, now }: { row: RosterRow; now: number }) {
  const { t } = useTranslation();
  const { groups } = useShell();
  const { need, line, meta, steps } = useBotNow(
    row,
    now,
    (id) => groups.groups.find((group) => group.id === id)?.name,
  );
  return (
    <View className="gap-1 rounded-xl bg-fill-1 px-4 py-3.5">
      <View className="min-h-6 flex-row items-center gap-2">
        <Text size="caption" tone="ink-3" className="flex-1">
          {t("bots.summary.now")}
        </Text>
        {need ? <NeedTag need={need} /> : null}
      </View>
      <Text size="subhead">{line}</Text>
      {meta ? (
        <Text size="footnote" tone="ink-2">
          {meta}
        </Text>
      ) : null}
      {steps ? (
        <View className="mt-2 h-1 overflow-hidden rounded-full bg-line">
          <View
            className="h-full rounded-full bg-ink"
            style={{ width: `${Math.min(100, (steps.done / steps.total) * 100)}%` }}
          />
        </View>
      ) : null}
      {need ? (
        <View className="mt-2 self-start">
          <Button size="sm" onPress={() => go("/waiting")}>
            {t("bots.summary.reply")}
          </Button>
        </View>
      ) : null}
    </View>
  );
}

/** A titled part of the summary, its count at the heading's end. */
function Part({ title, aside, children }: { title: string; aside?: string; children: ReactNode }) {
  return (
    <View className="gap-1">
      <View className="flex-row items-baseline justify-between gap-3">
        <Text strong accessibilityRole="header" className="shrink">
          {title}
        </Text>
        {aside ? (
          <Text size="caption" tone="ink-3" className="tabular-nums">
            {aside}
          </Text>
        ) : null}
      </View>
      {children}
    </View>
  );
}

function Quiet({ children }: { children: string }) {
  return (
    <Text size="footnote" tone="ink-2" className="py-2">
      {children}
    </Text>
  );
}

function Bones() {
  const { t } = useTranslation();
  return (
    <View
      accessible
      accessibilityLabel={t("common.loading")}
      accessibilityState={{ busy: true }}
      className="gap-3 py-2"
    >
      <View className="h-3.5 w-40 rounded-full bg-fill-2" />
      <View className="h-3.5 w-32 rounded-full bg-fill-1" />
    </View>
  );
}

/** The Bot's routines: each one's name, when it runs and when it runs next. */
function Routines({ botId }: { botId: string }) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const say = useRoutineWords();
  const list = useQuery({
    ...orpc.routines.list.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
  });
  const routines = list.data?.routines;
  return (
    <Part
      title={t("bots.summary.routines")}
      aside={routines?.length ? String(routines.length) : undefined}
    >
      {list.isPending ? (
        <Bones />
      ) : !routines ? (
        <Quiet>{t("bots.summary.loadFailed")}</Quiet>
      ) : list.data?.offline.includes(botId) ? (
        <Quiet>{t("routines.tile.offline")}</Quiet>
      ) : routines.length === 0 ? (
        <Quiet>{t("bots.summary.noRoutines")}</Quiet>
      ) : (
        routines.map((routine) => (
          <View
            key={routineKey(routine.botId, routine.id)}
            accessible
            className="min-h-13 flex-row items-center gap-3 py-1.5"
          >
            <View className="size-8 items-center justify-center rounded-lg bg-fill-1">
              <Icon icon={AlarmClock} size={16} />
            </View>
            <View className="min-w-0 flex-1">
              <Text size="subhead" numberOfLines={1}>
                {say.name(routine)}
              </Text>
              <Text size="caption" tone="ink-3" numberOfLines={1}>
                {say.schedule(routine)}
              </Text>
            </View>
            <Text size="caption" tone="ink-2" className="tabular-nums">
              {routine.status === "paused" ? t("routines.tile.paused") : say.next(routine)}
            </Text>
          </View>
        ))
      )}
    </Part>
  );
}

/** The tool families the Bot has on, by their names in the person's language. */
function Abilities({ botId }: { botId: string }) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const tools = useQuery({
    ...orpc.abilities.tools.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
  });
  const on = tools.data?.filter((family) => family.on) ?? [];
  return (
    <Part title={t("bots.summary.abilities")}>
      {tools.isPending ? (
        <Bones />
      ) : !tools.data ? (
        <Quiet>{t("bots.summary.loadFailed")}</Quiet>
      ) : on.length === 0 ? (
        <Quiet>{t("bots.summary.noAbilities")}</Quiet>
      ) : (
        <View className="flex-row flex-wrap gap-1.5 pt-1.5">
          {on.map((family) => {
            const key = toolFamilyKey(family.name);
            return (
              <View key={family.name} className="rounded-full bg-fill-1 px-3 py-1">
                <Text size="footnote">
                  {key ? t(`abilities.families.${key}.name`) : fallbackToolTitle(family)}
                </Text>
              </View>
            );
          })}
        </View>
      )}
    </Part>
  );
}

/** This month's spend, against the Bot's own budget when it has one and as a share of the company's. */
function Month({
  spend,
  companyCents,
}: {
  spend: Exclude<BotSpend, null>;
  companyCents: number | null;
}) {
  const { t } = useTranslation();
  const money = useMoney();
  if (!spend)
    return (
      <Part title={t("bots.summary.month")}>
        <Bones />
      </Part>
    );
  const percent = spend.share === null ? null : Math.round(spend.share * 100);
  const share = companyCents ? Math.round((spend.spentCents / companyCents) * 100) : null;
  return (
    <Part title={t("bots.summary.month")}>
      <View className="flex-row items-baseline gap-1.5">
        <Text size="large" className="tabular-nums">
          {money(spend.spentCents)}
        </Text>
        <Text size="footnote" tone="ink-3" numberOfLines={1} className="flex-1 tabular-nums">
          {spend.rule ? t("bots.summary.limit", { limit: money(spend.rule.limitCents) }) : ""}
        </Text>
        {percent === null ? null : (
          <Text size="footnote" tone="ink-2" className="tabular-nums">
            {t("bots.summary.percent", { percent })}
          </Text>
        )}
      </View>
      <SpendBar spend={spend} />
      {share === null ? null : (
        <Text size="caption" tone="ink-3" className="mt-1">
          {t("bots.summary.share", { percent: share })}
        </Text>
      )}
    </Part>
  );
}
