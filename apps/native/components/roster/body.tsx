import {
  dateFormat,
  filterCounts,
  groupRosterRow,
  type RosterFilter,
  type RosterSuggestion,
  suggestionFor,
} from "@novogent/core";
import { useApi, useTodaysWork } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { FilterPills } from "@novogent/ui-native/components/filter-pills";
import { Icon } from "@novogent/ui-native/components/icon";
import { Card } from "@novogent/ui-native/components/list";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { EmptyState, ListSkeleton, LoadError } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { useQuery } from "@tanstack/react-query";
import { CalendarCheck, Plus, X } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { HermesRepairLink } from "@/components/settings/hermes-offline";
import { useShell } from "@/components/shell/shell-context";
import { go } from "@/lib/go";
import { useSession } from "@/lib/session";

import { RosterList, useSectionActions } from "./list";

/** Today's weekday and date in the person's language, over the Bots. */
export function useToday(): string {
  const { i18n } = useTranslation();
  return dateFormat(i18n.language, { weekday: "long", day: "numeric", month: "long" }).format(
    new Date(),
  );
}

/** All, Working and Waiting over the roster, each with its count. */
export function ListFilter() {
  const { t } = useTranslation();
  const { roster, groups, listFilter, setListFilter, wide } = useShell();
  const counts = useMemo(
    () =>
      filterCounts(
        roster.rows,
        [...groups.groups, ...groups.closed].map((group) =>
          groupRosterRow(group, groups.unread.has(group.id)),
        ),
      ),
    [roster.rows, groups.groups, groups.closed, groups.unread],
  );
  return (
    <FilterPills<RosterFilter>
      label={t("roster.filter.label")}
      value={listFilter}
      onChange={setListFilter}
      options={[
        { value: "all", label: t("roster.filter.all"), count: counts.all },
        {
          value: "working",
          label: t("roster.filter.working"),
          count: counts.working,
          dot: "success",
        },
        {
          value: "waiting",
          label: t(wide ? "roster.filter.waiting" : "roster.filter.waitingForYou"),
          count: counts.waiting,
          dot: "warning",
        },
      ]}
    />
  );
}

const NO_WORK_KEY = "novogent:roster:no-work";

/**
 * Today's open tasks by name and how many are done, opening the board. Its place is kept while it
 * loads, unless there was nothing the last time or the server does not answer: a card that came
 * later would push the Bots away from under a finger.
 */
export function TodayWork() {
  const { t } = useTranslation();
  const { roster } = useShell();
  const { storage } = useSession();
  const { orpc } = useApi();
  const board = useQuery({ ...orpc.board.list.queryOptions(), meta: { ownErrorState: true } });
  const today = useTodaysWork(roster.now);
  const [emptyLast] = useState(() => storage.getItem(NO_WORK_KEY) !== null);
  const nothing = board.isSuccess ? !today : null;
  const away = roster.status === "offline" || roster.status === "unreachable";
  useEffect(() => {
    if (nothing === null) return;
    if (nothing) storage.setItem(NO_WORK_KEY, "1");
    else storage.removeItem(NO_WORK_KEY);
  }, [nothing, storage]);
  if (!today)
    return board.isPending && !emptyLast && !away ? (
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        className="min-h-18 flex-row items-center gap-3 rounded-3xl bg-elevated py-3.5 ps-3.5 pe-4 shadow-card"
      >
        <View className="size-11 rounded-xl bg-fill-2" />
        <View className="flex-1 gap-2">
          <View className="h-3 w-2/5 rounded-full bg-fill-2" />
          <View className="h-2.5 w-3/5 rounded-full bg-fill-1" />
        </View>
      </View>
    ) : null;
  const line = today.line ?? t("board.offline");
  const { count } = today;
  return (
    <Pressable
      testID="today"
      accessibilityLabel={[
        t("roster.today.title"),
        line,
        count ? t("roster.today.progress", count) : null,
      ]
        .filter(Boolean)
        .join(", ")}
      onPress={() => go("/board")}
      className="flex-row items-center gap-3 rounded-3xl bg-elevated py-3.5 ps-3.5 pe-4 shadow-card"
    >
      <View className="size-11 items-center justify-center rounded-xl bg-highlight">
        <Icon icon={CalendarCheck} size={20} tone="highlight-ink" />
      </View>
      <View className="flex-1 gap-0.5">
        <Text size="title" numberOfLines={1}>
          {t("roster.today.title")}
        </Text>
        <Text size="footnote" tone="ink-2" numberOfLines={1}>
          {line}
        </Text>
      </View>
      {count ? (
        <View className="w-19 gap-1.5">
          <Text size="footnote" className="text-end tabular-nums">
            {count.done} / {count.total}
          </Text>
          <View className="h-1 overflow-hidden rounded-full bg-fill-3">
            <View
              className="h-full rounded-full bg-accent"
              style={{ width: `${(count.done / count.total) * 100}%` }}
            />
          </View>
        </View>
      ) : null}
    </Pressable>
  );
}

/** How long the rows wait for the first list of groups, which would push them down later. */
const GROUPS_WAIT_MS = 1000;

/**
 * The roster in whatever state it is in: loading, what went wrong when nothing can be shown, the
 * last known rows under a notice when the connection dropped, otherwise the list.
 */
export function RosterBody() {
  const { t } = useTranslation();
  const { roster, groups } = useShell();
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setWaited(true), GROUPS_WAIT_MS);
    return () => clearTimeout(timer);
  }, []);
  const problem =
    roster.status === "offline" || roster.status === "unreachable" ? roster.status : null;
  if (
    roster.status === "loading" ||
    (roster.rows.length > 0 && groups.status === "loading" && !waited)
  )
    return <ListSkeleton rows={4} />;
  if (roster.rows.length === 0) {
    if (problem)
      return (
        <LoadError
          art={<BotFace botId="novogent" size={52} state="offline" />}
          message={t(
            problem === "offline" ? "roster.state.offlineText" : "roster.state.unreachableText",
          )}
          onRetry={roster.retry}
          action={problem === "unreachable" ? <HermesRepairLink /> : null}
        />
      );
    return (
      <EmptyState
        art={<BotFace botId="novogent" size={96} />}
        title={t(roster.canMake ? "roster.state.emptyTitle" : "roster.state.noneTitle")}
        body={t(roster.canMake ? "roster.state.emptyText" : "roster.state.noneText")}
        action={
          roster.canMake ? (
            <Button variant="primary" icon={Plus} onPress={() => go("/bots/new")}>
              {t("bots.newBot")}
            </Button>
          ) : (
            <Button onPress={() => go("/company/organization")}>
              {t("roster.state.noneAction")}
            </Button>
          )
        }
      />
    );
  }
  return (
    <View className="gap-3">
      {problem ? (
        <View accessibilityLiveRegion="polite" className="flex-row items-center gap-2 px-1">
          <Text size="footnote" tone="ink-2" className="flex-1">
            {t(
              problem === "offline" ? "roster.state.offlineTitle" : "roster.state.unreachableTitle",
            )}
          </Text>
          {problem === "unreachable" ? (
            <>
              <HermesRepairLink size="sm" />
              <Button size="sm" onPress={roster.retry}>
                {t("common.retry")}
              </Button>
            </>
          ) : null}
        </View>
      ) : null}
      <RosterList />
    </View>
  );
}

const DISMISSED_KEY = "novogent:roster:dismissed";

/** One next step under the roster: another Bot, or sections once there are many. */
export function Suggestion() {
  const { t } = useTranslation();
  const { roster } = useShell();
  const { storage } = useSession();
  const sections = useSectionActions();
  const [dismissed, setDismissed] = useState(
    () =>
      new Set(
        (storage.getItem(DISMISSED_KEY) ?? "")
          .split(",")
          .filter((each): each is RosterSuggestion => each === "another" || each === "sort"),
      ),
  );
  if (roster.status !== "ready") return null;
  const kind = suggestionFor({
    bots: roster.rows.length,
    sections: roster.sections.length,
    canSort: roster.canSort,
    canMake: roster.canMake,
    dismissed,
  });
  if (!kind) return null;
  const dismiss = () => {
    const next = new Set(dismissed).add(kind);
    setDismissed(next);
    storage.setItem(DISMISSED_KEY, [...next].join(","));
  };
  const words = kind === "another" ? "another" : "sort";
  return (
    <Card>
      <View className="flex-row items-center">
        <View className="flex-1">
          <Pressable
            onPress={() => (kind === "another" ? go("/bots/new") : sections.startNew())}
            className="gap-0.5 px-4 py-3"
          >
            <Text strong>{t(`roster.suggestion.${words}Title`)}</Text>
            <Text size="footnote" tone="ink-2">
              {t(`roster.suggestion.${words}Text`)}
            </Text>
          </Pressable>
        </View>
        <IconButton icon={X} label={t("roster.suggestion.dismiss")} onPress={dismiss} />
      </View>
    </Card>
  );
}
