import type { Bot } from "@novogent/api/schemas/bots";
import type { ListedRun } from "@novogent/api/schemas/routines";
import { messageClock, previewPaths, readableLine, routineKey, timeHeader } from "@novogent/core";
import {
  rowsByDay,
  runAt,
  type RunListRow,
  useRecentRuns,
  waitingOn,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { FilterPills } from "@novogent/ui-native/components/filter-pills";
import { Icon } from "@novogent/ui-native/components/icon";
import { ListGroup } from "@novogent/ui-native/components/list";
import { Select } from "@novogent/ui-native/components/select";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { EmptyState, ListSkeleton, LoadError } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { TriangleAlert } from "lucide-react-native";
import { useRef, useState } from "react";
import { Pressable, View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { PreviewProvider } from "@/components/chat/preview-card";
import { go, type Path } from "@/lib/go";

import { RunDetail } from "./run-detail";

type Filter = "all" | "needs" | "failed";
type RunBot = Pick<Bot, "id" | "name" | "isDefault" | "hue">;

const some = (count: number) => (count > 0 ? { count } : {});

/**
 * Every routine's runs, newest first and by day: what each one found, which ones wait on the person
 * and which failed, filtered by those or by Bot. A run opens in full in a sheet.
 */
export function RunsList({ bots }: { bots: Bot[] }) {
  const { t, i18n } = useTranslation();
  const [filter, setFilter] = useState<Filter>("all");
  const [bot, setBot] = useState("");
  const [run, setRun] = useState<ListedRun | null>(null);
  const [open, setOpen] = useState(false);
  const leave = useRef<Path | null>(null);
  const runs = useRecentRuns({ limit: 300 });
  const botOf = (id: string): RunBot =>
    bots.find((each) => each.id === id) ?? { id, name: id, isDefault: false, hue: null };

  if (runs.isPending) return <ListSkeleton rows={4} />;
  if (runs.isError)
    return <LoadError message={t("routines.runs.loadError")} onRetry={() => void runs.refetch()} />;
  const all = runs.data;
  const needs = all.filter((each) => waitingOn(each) > 0);
  const failed = all.filter((each) => each.outcome === "failed");
  const shown = (filter === "needs" ? needs : filter === "failed" ? failed : all).filter(
    (each) => !bot || each.botId === bot,
  );
  const withRuns = [...new Set(all.map((each) => each.botId))];
  const now = Date.now();
  // The list reads itself again while the sheet is up; the open run is told as it stands now.
  const live = run
    ? (all.find(
        (each) =>
          each.id === run.id && each.routineId === run.routineId && each.botId === run.botId,
      ) ?? run)
    : null;

  return (
    <View className="gap-4">
      <Text size="footnote" tone="ink-2" className="px-1">
        {t("routines.runs.intro")}
      </Text>
      <View className="-mx-4">
        <FilterPills
          label={t("routines.runs.title")}
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: t("routines.runs.all") },
            {
              value: "needs",
              label: t("routines.runs.needsYou"),
              dot: "warning",
              ...some(needs.length),
            },
            {
              value: "failed",
              label: t("routines.runs.failedFilter"),
              dot: "danger",
              ...some(failed.length),
            },
          ]}
        />
      </View>
      {withRuns.length > 1 ? (
        <Select
          testID="runs-bot"
          label={t("routines.runs.botFilter")}
          value={bot}
          onChange={setBot}
          options={[
            { value: "", label: t("routines.runs.anyBot") },
            ...withRuns.map((id) => ({
              value: id,
              label: botOf(id).name,
              art: <BotFace botId={id} hue={hueForBot(botOf(id))} size={28} />,
            })),
          ]}
        />
      ) : null}

      {shown.length === 0 ? (
        <EmptyState
          title={all.length === 0 ? t("routines.runs.nothingYet") : t("routines.runs.nothingHere")}
        />
      ) : (
        rowsByDay(shown).map((group) => (
          <ListGroup
            key={group.day}
            title={
              timeHeader(group.at, now, i18n.language, {
                today: t("chat.today"),
                yesterday: t("chat.yesterday"),
              }).day
            }
          >
            {group.rows.map((row) => {
              const newest = row.kind === "run" ? row.run : row.runs[0];
              if (!newest) return null;
              return (
                <RunRow
                  key={`${routineKey(newest.botId, newest.routineId)}:${newest.id}`}
                  row={row}
                  run={newest}
                  bot={botOf(newest.botId)}
                  onOpen={() => {
                    setRun(newest);
                    setOpen(true);
                  }}
                />
              );
            })}
          </ListGroup>
        ))
      )}

      {live ? (
        <Sheet
          open={open}
          onClose={() => setOpen(false)}
          onGone={() => {
            const to = leave.current;
            leave.current = null;
            setRun(null);
            if (to) go(to);
          }}
          title={live.routine}
        >
          <PreviewProvider
            value={{
              botId: live.botId,
              botName: botOf(live.botId).name,
              onSend: null,
              paths: previewPaths([live.previews]),
              reports: false,
              version: 0,
            }}
          >
            <View className="px-5">
              <RunDetail
                name={live.routine}
                at={runAt(live)}
                text={live.output}
                run={live}
                botName={botOf(live.botId).name}
                heading={false}
                onGo={(path) => {
                  leave.current = path;
                  setOpen(false);
                }}
              />
            </View>
          </PreviewProvider>
        </Sheet>
      ) : null}
    </View>
  );
}

function RunRow({
  row,
  run,
  bot,
  onOpen,
}: {
  row: RunListRow;
  run: ListedRun;
  bot: RunBot;
  onOpen: () => void;
}) {
  const { t, i18n } = useTranslation();
  const time = messageClock(runAt(run), i18n.language);
  const quiet = row.kind === "quiet";
  const waiting = waitingOn(run);
  const status =
    run.outcome === "failed"
      ? t("routines.runs.failedStatus")
      : run.outcome === "running"
        ? t("routines.runs.runningStatus")
        : run.outcome === "unknown"
          ? t("routines.runs.unknownStatus")
          : null;
  const line = quiet
    ? t("routines.runs.quiet", { count: row.runs.length })
    : run.output
      ? readableLine(run.output)
      : run.reason
        ? t("chat.run.reason", { reason: run.reason })
        : "";
  const needs = waiting > 0 ? t("chat.run.needsYou", { count: waiting }) : null;
  return (
    <Pressable
      testID={`run-${run.id}`}
      accessibilityRole="button"
      accessibilityLabel={[
        t("routines.runs.open", { routine: run.routine, time }),
        bot.name,
        status,
        line,
        needs,
      ]
        .filter(Boolean)
        .join(", ")}
      onPress={onOpen}
      className="min-h-14 flex-row items-start gap-3 px-4 py-3 active:bg-fill-2"
    >
      <BotFace botId={bot.id} hue={hueForBot(bot)} size={28} />
      <View className="flex-1 gap-0.5">
        <View className="flex-row items-baseline gap-2">
          <Text size="subhead" strong tone={quiet ? "ink-2" : "ink"} className="flex-1">
            {run.routine}
          </Text>
          <Text size="footnote" tone="ink-2" className="tabular-nums">
            {time}
          </Text>
        </View>
        <Text size="caption" tone="ink-3">
          {bot.name}
        </Text>
        {status || line ? (
          <View className="flex-row items-start gap-1.5">
            {run.outcome === "failed" ? (
              <View className="mt-0.5">
                <Icon icon={TriangleAlert} size={14} tone="danger" />
              </View>
            ) : null}
            <Text size="footnote" tone="ink-2" numberOfLines={2} className="flex-1">
              {status ? (
                <Text size="footnote" strong>
                  {status}
                </Text>
              ) : null}
              {status && line ? " · " : null}
              {line}
            </Text>
          </View>
        ) : null}
        {needs ? (
          <View className="mt-1.5 self-start rounded-full bg-warning-soft px-2.5 py-0.5">
            <Text size="footnote" strong>
              {needs}
            </Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}
