import type { MemoryEntry, MemoryOverview } from "@novogent/api/schemas/memory";
import {
  flushForgets,
  useApi,
  useBotMemory,
  useMemoryEntries,
  useMemoryFiles,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { EmptyState, ListSkeleton } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { useEffect } from "react";
import { AppState, View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { Fold } from "@/components/computer/fold";
import { BotSubpage, useBotOf } from "@/components/connections/bot-subpage";
import { InlineConfirm } from "@/components/messaging/confirm";

import { LearnedFacts } from "./learned-facts";
import { LearningControls, PendingWrites } from "./learning";
import { failureOf, LoadProblem } from "./load-state";
import { MemoryEntryCard } from "./memory-entry";
import { RememberField } from "./remember-field";
import { useMemoryService } from "./use-memory-service";

/** As long as the notice with its Undo stays; Hermes cannot bring back what it forgot. */
const UNDO_MS = 8000;

/** What a Bot remembers, grouped as Hermes keeps it: read, fix and forget. */
export function MemoryScreen({ botId }: { botId: string }) {
  const { t } = useTranslation();
  const { tell } = useApi();
  const { name } = useBotOf(botId);
  const service = useMemoryService();
  const memory = useBotMemory({
    botId,
    name,
    undoMs: UNDO_MS,
    onForgotten: ({ undo }) =>
      tell({
        text: t("memory.forgotten", { name }),
        action: { label: t("memory.undo"), onPress: undo },
      }),
  });
  const { list } = memory;

  // An app that goes away sends what it holds back rather than keep it from Hermes for good.
  useEffect(() => {
    const seen = AppState.addEventListener("change", (state) => {
      if (state === "background") flushForgets();
    });
    return () => seen.remove();
  }, []);

  return (
    <BotSubpage
      botId={botId}
      title={t("memory.title", { name })}
      intro={t("memory.subtitle", { name })}
    >
      {list.isPending ? (
        <ListSkeleton />
      ) : list.isError ? (
        <LoadProblem
          botId={botId}
          failure={failureOf(list.error)}
          message={t("memory.loadFailed", { name })}
          onRetry={() => void list.refetch()}
        />
      ) : (
        <>
          <PendingWrites botId={botId} name={name} />
          <RememberField botId={botId} name={name} onSent={memory.watch} />
          <MemoryList
            botId={botId}
            name={name}
            overview={list.data}
            hidden={memory.hidden}
            onForget={memory.forget}
            onChanged={memory.refresh}
            onSaved={memory.saved}
            onForgetAll={memory.forgetAll}
          />
          {service.data?.on ? (
            <LearnedFacts
              memory={`bot:${botId}`}
              kind="bot"
              name={name}
              heading={t("memory.learned.title.bot", { name })}
            />
          ) : null}
          <LearningControls botId={botId} name={name} />
          <Details botId={botId} name={name} overview={list.data} />
        </>
      )}
    </BotSubpage>
  );
}

function MemoryList({
  botId,
  name,
  overview,
  hidden,
  onForget,
  onChanged,
  onSaved,
  onForgetAll,
}: {
  botId: string;
  name: string;
  overview: MemoryOverview;
  hidden: ReadonlySet<string>;
  onForget: (entry: MemoryEntry) => void;
  onChanged: () => Promise<unknown>;
  onSaved: (entry: MemoryEntry, text: string) => void;
  onForgetAll: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const { count, kinds, stopEditing } = useMemoryEntries(overview, hidden, { onSaved, onForget });

  if (count === 0)
    return (
      <EmptyState
        art={<BotFace botId={botId} size={64} />}
        title={t("memory.empty.title")}
        body={t("memory.empty.body", { name })}
      />
    );

  return (
    <>
      {kinds.map(({ kind, on, tight, room, entries }) => (
        <View key={kind} testID={`memory-${kind}`} className="gap-2">
          <View className="flex-row flex-wrap items-baseline justify-between gap-x-3 px-1">
            <Text size="footnote" tone="ink-2" strong accessibilityRole="header">
              {t(`memory.kinds.${kind}`)}
            </Text>
            {room ? (
              <Text
                size="caption"
                tone={tight ? "ink" : "ink-2"}
                strong={tight}
                className="tabular-nums"
              >
                {room}
              </Text>
            ) : null}
          </View>
          {entries.map(({ key, entry, editing, landed, edit, done, forget }) => (
            <MemoryEntryCard
              key={key}
              botId={botId}
              name={name}
              entry={entry}
              overview={overview}
              editing={editing}
              landed={landed}
              onEdit={edit}
              onDone={done}
              onForget={forget}
              onShowLatest={() => {
                stopEditing();
                void onChanged();
              }}
            />
          ))}
          {tight ? (
            <Text size="footnote" tone="warning" className="px-1">
              {t("memory.nearlyFull", { name })}
            </Text>
          ) : null}
          {!on ? (
            <Text size="footnote" tone="ink-2" className="px-1">
              {t("memory.kindOff", { name })}
            </Text>
          ) : null}
        </View>
      ))}
      <Text size="footnote" tone="ink-2" className="px-1">
        {t("memory.hintTouch")}
      </Text>
      <InlineConfirm
        trigger={(open) => (
          <Button testID="forget-all" variant="quietDanger" onPress={open}>
            {t("memory.forgetAll.open")}
          </Button>
        )}
        title={t("memory.forgetAll.title", { name })}
        body={t("memory.forgetAll.body", { count, name })}
        confirm={t("memory.forgetAll.confirm")}
        working={t("memory.forgetAll.working")}
        failed={t("memory.forgetAll.failed")}
        onConfirm={onForgetAll}
      />
    </>
  );
}

function Details({
  botId,
  name,
  overview,
}: {
  botId: string;
  name: string;
  overview: MemoryOverview;
}) {
  const { t } = useTranslation();
  const lines = [
    t("knowledge.freshStart", { name }),
    t("memory.files"),
    ...useMemoryFiles(overview),
    overview.service
      ? t("memory.service", { service: overview.service })
      : t("memory.serviceBuiltIn"),
    t("knowledge.profile", { profile: botId }),
  ];
  return (
    <View className="px-1">
      <Fold title={t("knowledge.details")}>
        <View className="gap-1">
          {lines.map((line) => (
            <Text key={line} size="footnote" tone="ink-2">
              {line}
            </Text>
          ))}
        </View>
      </Fold>
    </View>
  );
}
