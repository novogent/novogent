import type { MemoryEntry, MemoryKind, MemoryOverview } from "@novogent/api/schemas/memory";
import { groupMemory, MEMORY_KINDS, memoryEntryKey, roomLevel, roomShare } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { TriangleAlert } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";

import { BotSubpage, useBotOf } from "@/components/connections/bot-subpage";
import { BotFace } from "@/components/bot-face";
import { EmptyState, ListSkeleton } from "@/components/states";
import { orpc, client } from "@/utils/orpc";

import { ForgetEverything } from "./forget-everything";
import { LearningControls, PendingWrites } from "./learning";
import { forgetQueueFor, UNDO_TOAST_MS } from "./forget-queue";
import { LearnedFacts } from "./learned-facts";
import { failureOf, LoadProblem } from "./load-state";
import { MemoryEntryCard } from "./memory-entry";
import { RememberField } from "./remember-field";
import { useFinePointer } from "./use-fine-pointer";
import { useMemoryService } from "./use-memory-service";

/** After asking the Bot to remember something, the list looks for the new entry this long. */
const WATCH_MS = 45_000;

/** What a Bot remembers, grouped as Hermes keeps it: read, fix and forget. */
export function MemoryScreen({ botId }: { botId: string }) {
  const { t } = useTranslation();
  const { name } = useBotOf(botId);
  const queryClient = useQueryClient();
  const input = { botId };
  const [watching, setWatching] = useState(false);
  const service = useMemoryService();
  const list = useQuery({
    ...orpc.memory.list.queryOptions({ input }),
    meta: { ownErrorState: true },
    refetchInterval: watching ? 4000 : false,
  });
  const queue = forgetQueueFor(botId, {
    failed: t("memory.forgetFailed"),
    changed: t("memory.forgetChanged"),
  });
  const hidden = useSyncExternalStore(queue.subscribe, queue.hidden, queue.hidden);

  useEffect(() => {
    if (!watching) return;
    const timer = setTimeout(() => setWatching(false), WATCH_MS);
    return () => clearTimeout(timer);
  }, [watching]);

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: orpc.memory.list.queryKey({ input }) });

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
          <RememberField botId={botId} name={name} onSent={() => setWatching(true)} />
          <MemoryList
            botId={botId}
            name={name}
            overview={list.data}
            hidden={hidden}
            onForget={(entry) => {
              queue.forget(entry.id);
              toast(t("memory.forgotten", { name }), {
                description: t("memory.undoUntil"),
                duration: UNDO_TOAST_MS,
                action: { label: t("memory.undo"), onClick: () => queue.undo(entry.id) },
                onAutoClose: () => queue.release(entry.id),
                onDismiss: () => queue.release(entry.id),
              });
            }}
            onChanged={refresh}
            onSaved={(entry, text) => {
              // The new text shows at once; the entry's new id arrives with the next read.
              queryClient.setQueryData(orpc.memory.list.queryKey({ input }), (data) =>
                data
                  ? {
                      ...data,
                      entries: data.entries.map((e) => (e.id === entry.id ? { ...e, text } : e)),
                    }
                  : data,
              );
              void refresh();
            }}
            onForgetAll={async () => {
              queue.clear();
              await client.memory.forgetAll(input);
              queryClient.setQueryData(orpc.memory.list.queryKey({ input }), {
                ...list.data,
                entries: [],
                room: {
                  work: { ...list.data.room.work, used: 0 },
                  people: { ...list.data.room.people, used: 0 },
                },
              });
              toast.success(t("memory.forgetAll.done", { name }));
              document.getElementById("remember")?.focus();
              void refresh();
            }}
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
  onChanged: () => Promise<void>;
  onSaved: (entry: MemoryEntry, text: string) => void;
  onForgetAll: () => Promise<void>;
}) {
  const { t, i18n } = useTranslation();
  const finePointer = useFinePointer();
  const [editing, setEditing] = useState<string | null>(null);
  const [landed, setLanded] = useState<{ kind: MemoryKind; text: string } | null>(null);
  const hiddenKeys = new Set([...hidden].map(memoryEntryKey));
  const visible = overview.entries.filter((entry) => !hiddenKeys.has(memoryEntryKey(entry.id)));
  const groups = groupMemory(visible);
  const percent = new Intl.NumberFormat(i18n.language, {
    style: "percent",
    maximumFractionDigits: 0,
  });

  useEffect(() => {
    if (!landed) return;
    const timer = setTimeout(() => setLanded(null), 1600);
    return () => clearTimeout(timer);
  }, [landed]);

  if (visible.length === 0) {
    return (
      <EmptyState
        art={<BotFace botId={botId} size={64} />}
        title={t("memory.empty.title")}
        className="animate-rise"
      >
        {t("memory.empty.body", { name })}
      </EmptyState>
    );
  }

  return (
    <>
      {MEMORY_KINDS.map((kind) => {
        const entries = groups[kind];
        if (entries.length === 0) return null;
        const room = overview.room[kind];
        const share = roomShare(room.used, room.limit);
        const level = roomLevel(room.used, room.limit);
        return (
          <section key={kind} aria-labelledby={`memory-${kind}`} className="space-y-2">
            <div className="flex items-baseline justify-between gap-3 px-4">
              <h2 id={`memory-${kind}`} className="text-footnote font-semibold text-ink-2">
                {t(`memory.kinds.${kind}`)}
              </h2>
              {share !== null ? (
                <span
                  className={`shrink-0 text-caption tabular-nums ${level === "plenty" ? "text-ink-2" : "font-semibold text-ink"}`}
                >
                  {t("memory.room", { share: percent.format(share) })}
                </span>
              ) : null}
            </div>
            <ul className="flex flex-col gap-2">
              {entries.map((entry) => (
                <MemoryEntryCard
                  key={memoryEntryKey(entry.id)}
                  botId={botId}
                  name={name}
                  entry={entry}
                  overview={overview}
                  editing={editing === memoryEntryKey(entry.id)}
                  landed={landed !== null && landed.kind === kind && landed.text === entry.text}
                  finePointer={finePointer}
                  onEdit={() => setEditing(memoryEntryKey(entry.id))}
                  onDone={(saved) => {
                    setEditing(null);
                    if (saved === null) return;
                    setLanded({ kind, text: saved });
                    onSaved(entry, saved);
                  }}
                  onForget={() => {
                    if (editing === memoryEntryKey(entry.id)) setEditing(null);
                    onForget(entry);
                  }}
                  onShowLatest={() => {
                    setEditing(null);
                    void onChanged();
                  }}
                />
              ))}
            </ul>
            {level !== "plenty" ? (
              <p className="flex gap-1.5 px-4 text-footnote text-pretty text-ink-2">
                <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-warning" aria-hidden />
                {t("memory.nearlyFull", { name })}
              </p>
            ) : null}
            {!room.on ? (
              <p className="px-4 text-footnote text-ink-2">{t("memory.kindOff", { name })}</p>
            ) : null}
          </section>
        );
      })}
      <p className="px-4 text-footnote text-pretty text-ink-2">
        {finePointer ? t("memory.hintPointer") : t("memory.hintTouch")}
      </p>
      <ForgetEverything name={name} count={visible.length} onConfirm={onForgetAll} />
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
  const { t, i18n } = useTranslation();
  const number = new Intl.NumberFormat(i18n.language);
  const files: Record<MemoryKind, string> = { work: "MEMORY.md", people: "USER.md" };
  return (
    <details className="group rounded-xl px-2 text-footnote text-ink-2">
      <summary className="inline-flex min-h-11 cursor-pointer items-center rounded-lg px-2 font-medium text-ink-2 select-none hover:text-ink">
        {t("knowledge.details")}
      </summary>
      <div className="mt-1 space-y-1 px-2 pb-2 text-pretty">
        <p>{t("knowledge.freshStart", { name })}</p>
        <p>{t("memory.files")}</p>
        {MEMORY_KINDS.map((kind) => {
          const room = overview.room[kind];
          return room.limit === null ? null : (
            <p key={kind} className="tabular-nums">
              {t("memory.fileRoom", {
                file: files[kind],
                used: number.format(room.used),
                limit: number.format(room.limit),
              })}
            </p>
          );
        })}
        <p>
          {overview.service
            ? t("memory.service", { service: overview.service })
            : t("memory.serviceBuiltIn")}
        </p>
        <p>{t("knowledge.profile", { profile: botId })}</p>
      </div>
    </details>
  );
}
