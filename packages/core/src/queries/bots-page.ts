import type { Bot, BusyInput } from "@novogent/api/schemas/bots";
import { useLanguage, useTranslation } from "@novogent/i18n";
import { type BotFaceState, hueForBot } from "@novogent/tokens";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import {
  busiestDay,
  dateFormat,
  isNotFound,
  summarizeWeek,
  toolKind,
  useBotChat,
} from "../index.ts";
import { useApi } from "./api.ts";
import { NAMELESS_BOT } from "./bot-name.ts";
import { useServerZone } from "./clock.ts";

/** Every Bot the person sees, for a screen that says itself when they cannot be read. */
export function useBotList() {
  const { orpc } = useApi();
  return useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
}

/** The Bot a page belongs to: its name, hue and section, and whether it exists at all. */
export function useBotOf(botId: string) {
  const { orpc } = useApi();
  const bots = useQuery(orpc.bots.list.queryOptions());
  const bot = bots.data?.find((candidate) => candidate.id === botId);
  return {
    name: bot?.name ?? NAMELESS_BOT,
    hue: hueForBot(bot ?? { id: botId }),
    section: bot?.section ?? null,
    missing: bots.isSuccess && !bot,
    others: (bots.data ?? []).filter((candidate) => candidate.id !== botId),
  };
}

/** A Bot with its instructions and settings, for whoever manages it, and every Bot's name. */
export function useManagedBot(botId: string) {
  const { orpc } = useApi();
  const language = useLanguage();
  const details = useQuery({
    ...orpc.botAdmin.get.queryOptions({ input: { botId, language } }),
    meta: { ownErrorState: true },
    retry: (count, error) => !isNotFound(error) && count < 2,
  });
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  const takenNames = useMemo(() => (bots.data ?? []).map((bot) => bot.name), [bots.data]);
  return {
    details,
    takenNames,
    /** The Bot is not there anymore, as opposed to not read. */
    gone: details.isError && isNotFound(details.error),
  };
}

/** The model the Bot uses now, read for whoever may change it. */
export function useBotModel(bot: Bot, mayChange: boolean) {
  const { orpc } = useApi();
  const options = useQuery({
    ...orpc.models.options.queryOptions({ input: { botId: bot.id } }),
    enabled: mayChange,
    meta: { ownErrorState: true },
    retry: 1,
  });
  return { model: options.data?.current?.model ?? bot.model, modelPending: options.isPending };
}

/** What the Bot does right now in the person's chat with it: its face's state, and the words. */
export function useBotChatState(botId: string): {
  state: BotFaceState;
  activity: string | undefined;
} {
  const { t } = useTranslation();
  const { client } = useApi();
  const chat = useBotChat({ client, botId, pageSize: 1 });
  const step = chat.turn
    ? Object.values(chat.turn.steps).findLast((each) => each.status === "running")
    : undefined;
  const kind = step ? toolKind(step.tool) : null;
  return {
    // The reducer keeps "done" until the next turn; on this page a settled Bot is idle again.
    state: chat.state === "done" ? "idle" : chat.state,
    // The roster's live words, so the Bot says the same thing on both screens.
    activity: kind ? t(`roster.doing.${kind}`) : step?.label,
  };
}

const BUSY_INPUTS = ["redirect", "steer", "queue"] as const satisfies readonly BusyInput[];

/** Picks what a message sent during a reply does; the choice shows at once and goes back on a failure. */
export function useBusyInput(botId: string, saved: BusyInput) {
  const { t } = useTranslation();
  const language = useLanguage();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const [picked, setPicked] = useState<BusyInput | null>(null);
  const save = useMutation(
    orpc.bots.setBusyInput.mutationOptions({
      onSuccess: () =>
        queryClient.invalidateQueries({
          queryKey: orpc.botAdmin.get.queryKey({ input: { botId, language } }),
          exact: true,
        }),
      onError: () => {
        setPicked(null);
        tell({ tone: "error", text: t("chat.busyInput.saveFailed") });
      },
    }),
  );
  return {
    legend: t("chat.busyInput.title"),
    value: picked ?? saved,
    options: BUSY_INPUTS.map((how) => ({
      value: how,
      label: t(`chat.busyInput.${how}`),
      hint: t(`chat.busyInput.${how}Hint`),
    })),
    onChange: (mode: BusyInput) => {
      setPicked(mode);
      save.mutate({ botId, mode });
    },
  };
}

/**
 * The week with a Bot at a glance, in words: how often the person wrote to it, on which days, what
 * it cost this month and the work it reached for most. Null until something happened this week.
 */
export function useBotWeek(botId: string, name: string) {
  const { t, i18n } = useTranslation();
  const { orpc } = useApi();
  const week = useQuery({
    ...orpc.botAdmin.week.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
    staleTime: 5 * 60_000,
    retry: false,
  });
  const zone = useServerZone();
  const summary = week.data ? summarizeWeek(week.data, Date.now(), zone) : null;
  if (!summary) return null;

  const language = i18n.resolvedLanguage ?? i18n.language;
  const { month } = summary;
  const money = new Intl.NumberFormat(language, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: month && month.amount < 100 ? 2 : 0,
  });
  const weekday = (at: number, style: "narrow" | "long") =>
    dateFormat(language, { weekday: style }).format(at);
  const most = Math.max(1, ...summary.days.map((day) => day.messages));
  const busiest = busiestDay(summary.days);
  return {
    count: new Intl.NumberFormat(language).format(summary.messages),
    messages: t("botPage.week.messages", { count: summary.messages }),
    /** Spent this month; `estimated` when Hermes has only its own sums. */
    month: month && {
      estimated: month.estimated,
      amount: month.amount < 0.01 ? `< ${money.format(0.01)}` : money.format(month.amount),
    },
    /** The last seven days, oldest first; `share` is a day's part of the busiest one's messages. */
    days: summary.days.map((day, index) => ({
      key: day.key,
      letter: weekday(day.at, "narrow"),
      share: day.messages / most,
      today: index === summary.days.length - 1,
    })),
    /** The chart in a sentence, for whoever does not see it. */
    chart: t("botPage.week.chart", {
      name,
      day: busiest ? weekday(busiest.at, "long") : "",
      count: busiest?.messages ?? 0,
    }),
    kinds: summary.kinds.map(({ kind, count }) => ({
      kind,
      label: t(`botPage.kinds.${kind}`),
      count,
    })),
  };
}
