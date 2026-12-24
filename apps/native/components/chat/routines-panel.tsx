import type { ListedRun, Routine } from "@novogent/api/schemas/routines";
import { readableLine, routineKey } from "@novogent/core";
import {
  runAt,
  useBotRoutines,
  useRecentRuns,
  useRoutineWords,
  waitingOn,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Icon } from "@novogent/ui-native/components/icon";
import { ListGroup, Row } from "@novogent/ui-native/components/list";
import { ListSkeleton, LoadError } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { AlarmClock, Plus, TriangleAlert } from "lucide-react-native";
import { Pressable, View } from "react-native";

import { go, type Path } from "@/lib/go";

import type { PanelRun } from "./panel-run";

/** How many of the Bot's latest runs the tab lists; the Runs page holds the rest. */
const RUNS_SHOWN = 12;

/**
 * The Bot's routines beside its chat: each with when it runs next or how it last went, a way to add
 * one, and the Bot's latest runs, newest first. A routine opens its own page; a run opens over the
 * tab, as a result's card in the chat does, so the chat stays where it was.
 */
export function RoutinesPanel({
  botId,
  name,
  onRun,
  onGo = go,
}: {
  botId: string;
  name: string;
  onRun: (run: PanelRun) => void;
  /** Opens a page; a sheet that holds this closes first. */
  onGo?: (path: Path) => void;
}) {
  const { t } = useTranslation();
  const list = useBotRoutines(botId);
  // The same read the chat makes for its cards, so the two share it.
  const runs = useRecentRuns({ botId, limit: 80 });
  const routines = list.data?.routines ?? [];
  const offline = list.data?.offline.includes(botId);
  const latest = (runs.data ?? []).slice(0, RUNS_SHOWN);

  return (
    <View testID="routines-panel" className="gap-5 px-3 pt-1">
      {list.isPending ? (
        <ListSkeleton rows={2} />
      ) : list.isError ? (
        <LoadError message={t("routines.loadError")} onRetry={() => void list.refetch()} />
      ) : offline ? (
        <Text size="footnote" tone="ink-2" className="px-1">
          {t("routines.tile.offline")}
        </Text>
      ) : (
        <ListGroup title={t("chat.panel.routines")}>
          {routines.length === 0 ? (
            <Text size="footnote" tone="ink-3" className="px-4 py-3">
              {t("chat.routinesPanel.none", { name })}
            </Text>
          ) : null}
          {routines.map((routine) => (
            <RoutineRow
              key={routineKey(routine.botId, routine.id)}
              routine={routine}
              onOpen={() => onGo(`/bots/${routine.botId}/routines/${routine.id}`)}
            />
          ))}
          <Row
            testID="panel-new-routine"
            title={t("routines.newRoutine")}
            leading={<Icon icon={Plus} />}
            onPress={() => onGo(`/bots/${botId}/routines?new=true`)}
          />
        </ListGroup>
      )}

      {offline && !latest.length ? null : runs.isPending ? (
        <ListSkeleton rows={3} />
      ) : runs.isError ? (
        <LoadError message={t("routines.runs.loadError")} onRetry={() => void runs.refetch()} />
      ) : (
        <ListGroup title={t("chat.routinesPanel.runs")}>
          {latest.length === 0 ? (
            <Text size="footnote" tone="ink-3" className="px-4 py-3">
              {t("chat.routinesPanel.noRuns")}
            </Text>
          ) : null}
          {latest.map((run) => (
            <RunRow
              key={`${routineKey(run.botId, run.routineId)}:${run.id}`}
              run={run}
              onOpen={onRun}
            />
          ))}
          {latest.length === 0 ? null : (
            <Row
              testID="panel-all-runs"
              title={t("chat.routinesPanel.allRuns")}
              opens
              onPress={() => onGo("/routines?view=runs")}
            />
          )}
        </ListGroup>
      )}
    </View>
  );
}

/** A routine: its name, when it runs, and what is next or that it stopped or keeps failing. */
function RoutineRow({ routine, onOpen }: { routine: Routine; onOpen: () => void }) {
  const { t } = useTranslation();
  const words = useRoutineWords();
  const failing = routine.failing !== null && routine.status === "on";
  const next = routine.status === "on" ? words.next(routine) : null;
  const state = routine.running
    ? t("routines.card.running")
    : routine.status === "paused"
      ? t("routines.card.paused")
      : routine.status === "done"
        ? t("routines.card.done")
        : next
          ? t("routines.card.next", { when: next })
          : null;
  return (
    <Row
      testID={`panel-routine-${routine.id}`}
      title={words.name(routine)}
      subtitle={[words.schedule(routine), state].filter(Boolean).join(" · ")}
      leading={
        <Icon
          icon={failing ? TriangleAlert : AlarmClock}
          size={16}
          tone={failing ? "danger" : "ink-2"}
        />
      }
      opens
      onPress={onOpen}
    />
  );
}

/** A run: its routine and time, its first words or how it ended, and what it waits on. */
function RunRow({ run, onOpen }: { run: ListedRun; onOpen: (run: PanelRun) => void }) {
  const { t } = useTranslation();
  const words = useRoutineWords();
  const at = runAt(run);
  const waiting = waitingOn(run);
  const needs = waiting > 0 ? t("chat.run.needsYou", { count: waiting }) : null;
  const line =
    run.outcome === "running"
      ? t("routines.runs.running")
      : run.outcome === "failed"
        ? run.reason
          ? t("chat.run.reason", { reason: run.reason })
          : t("routines.runs.failedStatus")
        : run.outcome === "quiet"
          ? t("routines.runs.quietLine")
          : run.output
            ? readableLine(run.output)
            : t("chat.run.noResult");
  return (
    <Pressable
      testID={`panel-run-${run.id}`}
      accessibilityRole="button"
      accessibilityLabel={[run.routine, words.moment(at), line, needs].filter(Boolean).join(", ")}
      onPress={() =>
        onOpen({
          key: `run-${routineKey(run.botId, run.routineId)}:${run.id}`,
          name: run.routine,
          at,
          text: run.output,
          run,
        })
      }
      className="min-h-12 flex-row items-start gap-3 px-4 py-2.5 active:bg-fill-2"
    >
      <View className="mt-0.5 size-4 items-center justify-center">
        {run.outcome === "failed" ? (
          <Icon icon={TriangleAlert} size={16} tone="danger" />
        ) : (
          <View
            className={`size-2 rounded-full ${run.outcome === "running" ? "bg-accent" : "bg-ink-3"}`}
          />
        )}
      </View>
      <View className="flex-1 gap-0.5">
        <View className="flex-row items-baseline gap-2">
          <Text size="subhead" strong className="flex-1">
            {run.routine}
          </Text>
          <Text size="caption" tone="ink-3" className="tabular-nums">
            {words.moment(at)}
          </Text>
        </View>
        <Text size="footnote" tone="ink-2" numberOfLines={2}>
          {line}
        </Text>
        {needs ? (
          <View className="mt-1 self-start rounded-full bg-warning-soft px-2 py-0.5">
            <Text size="caption" strong>
              {needs}
            </Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}
