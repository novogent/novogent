import type { Routine, RoutineRun } from "@novogent/api/schemas/routines";
import { foldRuns, type RunGroup } from "@novogent/core";
import { useRoutineRuns, useRoutineWords, useRunTally, useRunWords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Card } from "@novogent/ui-native/components/list";
import { ListSkeleton, LoadError } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { type ReactNode, useState } from "react";
import { View } from "react-native";

// The strip of recent runs on a routine's page shows this many.
const STRIP = 8;
// Above this many characters a result opens folded, with "Show all".
const LONG = 600;

type Outcome = RoutineRun["outcome"];

/** How each outcome reads: its words on the status pill and the colour of its dot and bar. */
const LOOK: Record<Outcome, { label: string; dot: string; bar: string }> = {
  running: { label: "routines.runs.runningStatus", dot: "bg-success", bar: "h-full bg-success" },
  ok: { label: "routines.runs.ok", dot: "bg-success", bar: "h-full bg-success" },
  failed: { label: "routines.runs.failedStatus", dot: "bg-warning", bar: "h-full bg-warning" },
  quiet: {
    label: "routines.runs.quietStatus",
    dot: "border-[1.5px] border-ink-3",
    bar: "h-2/5 bg-line",
  },
  skipped: {
    label: "routines.runs.skippedStatus",
    dot: "border-[1.5px] border-ink-3",
    bar: "h-2/5 bg-line",
  },
  missed: {
    label: "routines.runs.missedStatus",
    dot: "border-[1.5px] border-warning",
    bar: "h-2/5 bg-warning",
  },
  stopped: { label: "routines.runs.stoppedStatus", dot: "bg-ink-3", bar: "h-full bg-fill-3" },
  cut: { label: "routines.runs.cutStatus", dot: "bg-warning", bar: "h-2/5 bg-success" },
  undelivered: {
    label: "routines.runs.undeliveredStatus",
    dot: "bg-warning",
    bar: "h-full bg-success",
  },
  unchecked: {
    label: "routines.runs.uncheckedStatus",
    dot: "border-[1.5px] border-warning",
    bar: "h-2/5 bg-warning",
  },
  unknown: {
    label: "routines.runs.unknownStatus",
    dot: "border-[1.5px] border-ink-3",
    bar: "h-full bg-fill-3",
  },
};

/**
 * The tile of a routine's last runs: one bar each, oldest to newest, a full green bar for a run
 * that found something, a short grey one for a quiet run and a full amber one for a failure.
 */
export function RunStrip({
  routine,
  botId,
  fast,
}: {
  routine: Routine;
  botId: string;
  fast: boolean;
}) {
  const { t } = useTranslation();
  const runs = useRoutineRuns(routine, botId, fast);
  const recent = (runs.data ?? []).slice(0, STRIP).reverse();
  const words = useRunTally()(recent);
  return (
    <Tile
      label={
        recent.length > 0
          ? t("routines.detail.lastRuns", { count: recent.length })
          : t("routines.detail.runs")
      }
    >
      {runs.isError || (runs.isSuccess && recent.length === 0) ? (
        <Text size="caption" tone="ink-2">
          {runs.isError ? t("routines.runs.loadError") : t("routines.runs.none")}
        </Text>
      ) : (
        <>
          <View className="h-5.5 flex-row items-end gap-0.75">
            {Array.from({ length: STRIP }, (_, slot) => {
              const run = recent[slot - (STRIP - recent.length)];
              return (
                <View
                  key={slot}
                  className={`flex-1 rounded-sm ${
                    run ? LOOK[run.outcome].bar : runs.isPending ? "h-2/5 bg-fill-2" : ""
                  }`}
                />
              );
            })}
          </View>
          {words ? (
            <Text size="caption" tone="ink-2">
              {words}
            </Text>
          ) : null}
        </>
      )}
    </Tile>
  );
}

/** A grey tile of a routine's page: a small label over what it says. */
export function Tile({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View className="grow gap-1 rounded-xl bg-fill-1 px-4 py-3">
      <Text size="caption" tone="ink-3">
        {label}
      </Text>
      {children}
    </View>
  );
}

/**
 * A routine's newest runs, newest first: each with how it went, what it found, and when; quiet
 * runs and failures in a row told once. Results are the Bot's words as written.
 */
export function RunHistory({
  routine,
  botId,
  fast,
}: {
  routine: Routine;
  botId: string;
  /** Read again every few seconds: a run was just started. */
  fast: boolean;
}) {
  const { t } = useTranslation();
  const words = useRoutineWords();
  const runs = useRoutineRuns(routine, botId, fast);

  if (runs.isPending) return <ListSkeleton rows={2} />;
  if (runs.isError)
    return <LoadError message={t("routines.runs.loadError")} onRetry={() => void runs.refetch()} />;
  if (runs.data.length === 0)
    return (
      <Card className="px-4 py-5">
        <Text size="subhead" tone="ink-2" className="text-center">
          {routine.nextRunAt !== null
            ? t("routines.runs.first", { when: words.moment(routine.nextRunAt) })
            : t("routines.runs.none")}
        </Text>
      </Card>
    );
  return (
    <Card>
      {foldRuns(runs.data).map((group, index) => (
        <View key={groupKey(group)}>
          {index > 0 ? <View className="mx-4 h-px bg-line" /> : null}
          <GroupRow group={group} />
        </View>
      ))}
    </Card>
  );
}

const groupKey = (group: RunGroup) =>
  group.kind === "run" ? group.run.id : `${group.kind}-${group.runs[0]?.id ?? ""}`;

function GroupRow({ group }: { group: RunGroup }) {
  const { t } = useTranslation();
  const says = useRunWords();
  const words = useRoutineWords();
  const outcome: Outcome = group.kind === "run" ? group.run.outcome : group.kind;
  const newest = group.kind === "run" ? group.run : group.runs[0];
  const at = newest ? (newest.startedAt ?? newest.endedAt) : null;
  const look = LOOK[outcome];
  return (
    <View className="gap-1.5 px-4 py-3">
      <View className="flex-row items-center justify-between gap-3">
        <View className="min-h-6 shrink flex-row items-center gap-1.5 rounded-full bg-fill-1 px-2.5">
          <View className={`size-1.75 rounded-full ${look.dot}`} />
          <Text size="caption" strong className="shrink">
            {t(look.label)}
          </Text>
        </View>
        {at === null ? null : (
          <Text size="caption" tone="ink-3" className="tabular-nums">
            {words.moment(at)}
          </Text>
        )}
      </View>
      {group.kind === "quiet" || group.kind === "skipped" ? (
        <Text size="subhead" tone="ink-2">
          {t(`routines.runs.${group.kind}`, { count: group.runs.length })}
        </Text>
      ) : group.kind === "failed" ? (
        <>
          <Text size="subhead" strong>
            {t("routines.runs.failed", { count: group.runs.length })}
          </Text>
          {group.reason ? (
            <Text size="subhead" tone="ink-2">
              {t("routines.failing.reason", { reason: group.reason })}
            </Text>
          ) : null}
        </>
      ) : group.run.output ? (
        <Output text={group.run.output} />
      ) : (
        <Text size="subhead" tone="ink-2">
          {says.instead(group.run)}
        </Text>
      )}
    </View>
  );
}

/** The Bot's result as text: its paragraphs kept, nothing interpreted as markup. */
function Output({ text }: { text: string }) {
  const { t } = useTranslation();
  const long = text.length > LONG;
  const [all, setAll] = useState(false);
  return (
    <View className="gap-1">
      <Text size="subhead" selectable>
        {long && !all ? `${text.slice(0, LONG).trimEnd()}…` : text}
      </Text>
      {long ? (
        <View className="-ms-3 items-start">
          <Button
            variant="quiet"
            size="sm"
            onPress={() => setAll(!all)}
            accessibilityState={{ expanded: all }}
          >
            {all ? t("routines.runs.showLess") : t("routines.runs.showAll")}
          </Button>
        </View>
      ) : null}
    </View>
  );
}
