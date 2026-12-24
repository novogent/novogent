import type { LearnedFact, MemoryChange } from "@novogent/api/schemas/memory";
import {
  type LearnedKind,
  useAboutName,
  useAddFact,
  useApi,
  useChangeWords as useChangeWordsWith,
  useEditFact,
  useFactsFailure,
  useForgetFact,
  useLearnedFacts,
  useMemoryChanges,
  useUndoMemoryChange,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { EmptyState, ListSkeleton, LoadError } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { useQuery } from "@tanstack/react-query";
import { ArrowUp, ChevronDown, ChevronUp } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { useBotNames } from "@/components/company/rule-change";
import { useRosterWords } from "@/components/roster/words";
import { go } from "@/lib/go";

import { FactSearchForm } from "./fact-search";
import { NoteCard, NoteEditor, TellField } from "./note-card";

export type { LearnedKind } from "@novogent/core/queries";

/**
 * The facts one memory keeps in the company's memory service (ADR-026): add, search, change and
 * forget them, and undo any change from the memory's history. Renders nothing while memory is off,
 * so a screen can place it without asking first.
 */
export function LearnedFacts({
  memory,
  kind,
  name,
  heading,
}: {
  /**
   * The memory's key: `company`, `bot:<id>`, `group:<id>`, `person:<id>` or `team:<lead's member
   * key>`.
   */
  memory: string;
  kind: LearnedKind;
  /** The Bot's or group's name, or the team lead's, for the words about it. */
  name?: string;
  /** Shown above the facts, when the screen has more than this memory on it. */
  heading?: string;
}) {
  const { t } = useTranslation();
  const { search, facts, found, off, shown } = useLearnedFacts(memory);
  const { searched } = search;

  if (off) return null;

  return (
    <View testID={`learned-${memory}`} className="gap-3">
      {heading ? (
        <Text size="footnote" tone="ink-2" strong accessibilityRole="header" className="px-1">
          {heading}
        </Text>
      ) : null}
      <AddFact memory={memory} kind={kind} name={name} />
      {facts.isPending ? (
        <ListSkeleton />
      ) : facts.isError ? (
        <Problem error={facts.error} onRetry={() => void facts.refetch()} />
      ) : (
        <>
          <FactSearchForm
            id="fact-search"
            query={search.query}
            searched={searched}
            onQueryChange={search.change}
            onSearch={search.search}
            onClear={search.clear}
            searchLabel={t("memory.learned.search")}
            clearLabel={t("memory.learned.clearSearch")}
          />
          {searched !== null && found.isPending ? (
            <ListSkeleton rows={2} />
          ) : searched !== null && found.isError ? (
            <Problem error={found.error} onRetry={() => void found.refetch()} />
          ) : shown.length === 0 ? (
            <EmptyState
              title={
                searched !== null
                  ? t("memory.learned.noResults", { query: searched })
                  : t(`memory.learned.empty.${kind}`, { name })
              }
            />
          ) : (
            shown.map((fact) => <FactCard key={fact.id} memory={memory} fact={fact} />)
          )}
          {searched === null && facts.hasNextPage ? (
            <View className="items-center">
              <Button busy={facts.isFetchingNextPage} onPress={() => void facts.fetchNextPage()}>
                {t("memory.learned.older")}
              </Button>
            </View>
          ) : null}
          <History memory={memory} />
        </>
      )}
    </View>
  );
}

/** Memory is off: what Bots keep without it, and for the owner the way to turn it on. */
export function MemoryOffState() {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  return (
    <EmptyState
      title={t("memory.company.off")}
      action={
        access.data?.superadmin ? (
          <Button testID="memory-turn-on" onPress={() => go("/settings/memory")}>
            {t("memory.company.turnOn")}
          </Button>
        ) : undefined
      }
    />
  );
}

function Problem({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return <LoadError message={useFactsFailure("learned")(error)} onRetry={onRetry} />;
}

/** Who made a recorded memory change, and what it did to its note. */
export const useChangeWords = () => useChangeWordsWith(useBotNames());

function AddFact({ memory, kind, name }: { memory: string; kind: LearnedKind; name?: string }) {
  const { t } = useTranslation();
  const { text, setText, ready, failed, save } = useAddFact(memory);
  return (
    <View className="gap-1.5">
      <TellField
        id="fact-add"
        label={t(`memory.learned.add.${kind}`, { name })}
        value={text}
        onChange={setText}
        onSend={save}
        ready={ready}
        sendLabel={t("memory.learned.addSend")}
        returnKey="done"
        icon={ArrowUp}
      />
      {failed ? (
        <Text size="footnote" tone="danger" accessibilityRole="alert" className="px-4">
          {t("memory.learned.addFailed")}
        </Text>
      ) : null}
    </View>
  );
}

function FactCard({ memory, fact }: { memory: string; fact: LearnedFact }) {
  const { t } = useTranslation();
  const { tell } = useApi();
  const aboutName = useAboutName(useBotNames());
  const [editing, setEditing] = useState(false);
  const { forgetting, forget } = useForgetFact(memory, fact, (undo) =>
    tell({
      text: `${t("memory.learned.forgotten")} ${t("memory.learned.undoLater")}`,
      action: { label: t("memory.undo"), onPress: undo },
    }),
  );
  if (editing) return <FactEditor memory={memory} fact={fact} onDone={() => setEditing(false)} />;
  return (
    <NoteCard
      testID="fact"
      text={fact.text}
      about={fact.about ? t("memory.learned.about", { who: aboutName(fact.about) }) : undefined}
      busy={forgetting}
      onEdit={() => setEditing(true)}
      onForget={forget}
    />
  );
}

function FactEditor({
  memory,
  fact,
  onDone,
}: {
  memory: string;
  fact: LearnedFact;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { text, setText, empty, saving, failed, save } = useEditFact(memory, fact, onDone);
  return (
    <NoteEditor
      id="fact-edit"
      text={text}
      onChange={setText}
      maxLength={2000}
      saving={saving}
      ready={!empty}
      notice={failed ? t("memory.saveFailed") : null}
      onSave={save}
      onCancel={onDone}
    />
  );
}

/** The memory's latest changes by people and Bots, each latest one with its undo. */
function History({ memory }: { memory: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const changes = useMemoryChanges(memory, open);
  return (
    <View className="gap-2">
      <View className="items-start">
        <Button
          testID="fact-history"
          variant="quiet"
          icon={open ? ChevronUp : ChevronDown}
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen(!open)}
        >
          {t("memory.learned.history.title")}
        </Button>
      </View>
      {!open ? null : changes.isPending ? (
        <ListSkeleton rows={2} />
      ) : changes.isError ? (
        <Problem error={changes.error} onRetry={() => void changes.refetch()} />
      ) : changes.data.changes.length === 0 ? (
        <Text size="footnote" tone="ink-2" className="px-4">
          {t("memory.learned.history.empty")}
        </Text>
      ) : (
        changes.data.changes.map((change) => <ChangeRow key={change.id} change={change} />)
      )}
    </View>
  );
}

function ChangeRow({ change }: { change: MemoryChange }) {
  const { t } = useTranslation();
  const words = useRosterWords();
  const { who, what } = useChangeWords()(change);
  const undo = useUndoMemoryChange();
  const [busy, setBusy] = useState(false);
  const title = t(`memory.learned.history.${what}`, { who });
  return (
    <View className="flex-row items-start gap-3 px-4 py-1.5">
      <View className="flex-1 gap-0.5">
        <Text size="subhead">{title}</Text>
        <Text
          size="footnote"
          tone="ink-2"
          className={change.after === null ? "line-through" : undefined}
        >
          {change.after ?? change.before ?? ""}
        </Text>
        <Text size="caption" tone="ink-3">
          {words.time(change.at, Date.now())}
        </Text>
      </View>
      {change.undone ? (
        <Text size="footnote" tone="ink-3">
          {t("memory.learned.history.undone")}
        </Text>
      ) : change.undoable ? (
        <Button
          size="sm"
          busy={busy}
          accessibilityLabel={`${t("memory.undo")}, ${title}`}
          onPress={() => {
            setBusy(true);
            void undo(change.id).finally(() => setBusy(false));
          }}
        >
          {t("memory.undo")}
        </Button>
      ) : null}
    </View>
  );
}
