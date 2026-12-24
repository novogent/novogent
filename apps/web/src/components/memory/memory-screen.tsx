import type { MemoryEntry, MemoryOverview } from "@novogent/api/schemas/memory";
import {
  flushForgets,
  useBotMemory,
  useMemoryEntries,
  useMemoryFiles,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { TriangleAlert } from "lucide-react";
import { toast } from "sonner";

import { BotSubpage, useBotOf } from "@/components/connections/bot-subpage";
import { BotFace } from "@/components/bot-face";
import { EmptyState, ListSkeleton } from "@/components/states";

import { ForgetEverything } from "./forget-everything";
import { LearningControls, PendingWrites } from "./learning";
import { LearnedFacts } from "./learned-facts";
import { failureOf, LoadProblem } from "./load-state";
import { MemoryEntryCard } from "./memory-entry";
import { RememberField } from "./remember-field";
import { useFinePointer } from "./use-fine-pointer";
import { useMemoryService } from "./use-memory-service";

/** The longest a forget waits; its toast normally closes, and releases it, well before. */
const LONGEST_WAIT_MS = 5 * 60_000;

/** How long the undo toast stays when nothing pauses it. */
const UNDO_TOAST_MS = 7000;

// A page that goes away sends what it holds back rather than keep it from Hermes for good.
if (typeof window !== "undefined") window.addEventListener("pagehide", flushForgets);

/** What a Bot remembers, grouped as Hermes keeps it: read, fix and forget. */
export function MemoryScreen({ botId }: { botId: string }) {
  const { t } = useTranslation();
  const { name } = useBotOf(botId);
  const service = useMemoryService();
  const memory = useBotMemory({
    botId,
    name,
    undoMs: LONGEST_WAIT_MS,
    onForgotten: ({ undo, release }) =>
      toast(t("memory.forgotten", { name }), {
        description: t("memory.undoUntil"),
        duration: UNDO_TOAST_MS,
        action: { label: t("memory.undo"), onClick: undo },
        onAutoClose: release,
        onDismiss: release,
      }),
  });
  const { list } = memory;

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
            onForgetAll={async () => {
              await memory.forgetAll();
              document.getElementById("remember")?.focus();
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
  const { t } = useTranslation();
  const finePointer = useFinePointer();
  const { count, kinds, stopEditing } = useMemoryEntries(overview, hidden, { onSaved, onForget });

  if (count === 0) {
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
      {kinds.map(({ kind, on, tight, room, entries }) => (
        <section key={kind} aria-labelledby={`memory-${kind}`} className="space-y-2">
          <div className="flex items-baseline justify-between gap-3 px-4">
            <h2 id={`memory-${kind}`} className="text-footnote font-semibold text-ink-2">
              {t(`memory.kinds.${kind}`)}
            </h2>
            {room ? (
              <span
                className={`shrink-0 text-caption tabular-nums ${tight ? "font-semibold text-ink" : "text-ink-2"}`}
              >
                {room}
              </span>
            ) : null}
          </div>
          <ul className="flex flex-col gap-2">
            {entries.map(({ key, entry, editing, landed, edit, done, forget }) => (
              <MemoryEntryCard
                key={key}
                botId={botId}
                name={name}
                entry={entry}
                overview={overview}
                editing={editing}
                landed={landed}
                finePointer={finePointer}
                onEdit={edit}
                onDone={done}
                onForget={forget}
                onShowLatest={() => {
                  stopEditing();
                  void onChanged();
                }}
              />
            ))}
          </ul>
          {tight ? (
            <p className="flex gap-1.5 px-1 text-footnote text-pretty text-ink-2">
              <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-warning" aria-hidden />
              {t("memory.nearlyFull", { name })}
            </p>
          ) : null}
          {!on ? (
            <p className="px-1 text-footnote text-ink-2">{t("memory.kindOff", { name })}</p>
          ) : null}
        </section>
      ))}
      <p className="px-1 text-footnote text-pretty text-ink-2">
        {finePointer ? t("memory.hintPointer") : t("memory.hintTouch")}
      </p>
      <ForgetEverything name={name} count={count} onConfirm={onForgetAll} />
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
  const files = useMemoryFiles(overview);
  return (
    <details className="group rounded-xl px-2 text-footnote text-ink-2">
      <summary className="inline-flex min-h-11 cursor-pointer items-center rounded-lg px-2 font-medium text-ink-2 select-none hover:text-ink">
        {t("knowledge.details")}
      </summary>
      <div className="mt-1 space-y-1 px-2 pb-2 text-pretty">
        <p>{t("knowledge.freshStart", { name })}</p>
        <p>{t("memory.files")}</p>
        {files.map((file) => (
          <p key={file} className="tabular-nums">
            {file}
          </p>
        ))}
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
