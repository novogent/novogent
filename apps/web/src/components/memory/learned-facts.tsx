import type { LearnedFact, MemoryChange } from "@novogent/api/schemas/memory";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton, buttonVariants } from "@novogent/ui/components/button";
import { Input } from "@novogent/ui/components/field";
import { cn } from "@novogent/ui/lib/utils";
import { ORPCError } from "@orpc/client";
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowUp, CircleAlert, X } from "lucide-react";
import { useId, useRef, useState, type KeyboardEvent } from "react";
import { toast } from "sonner";

import { useRosterWords } from "@/components/roster/words";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";
import { useBotNames } from "@/lib/use-bot-names";
import { client, orpc } from "@/utils/orpc";

import {
  FACT_FIRST_PAGE,
  FACT_QUERY_META,
  FactSearchForm,
  factRetry,
  isMemoryOff,
  nextFactPage,
  shownFacts,
  useFactSearch,
} from "./fact-search";
import { useEditField } from "./use-edit-field";
import { useFinePointer } from "./use-fine-pointer";

/** Which memory a screen shows, for the words that change with it. */
export type LearnedKind = "company" | "bot" | "group" | "person" | "team";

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
  const headingId = useId();
  const search = useFactSearch();
  const { searched } = search;
  const facts = useInfiniteQuery({
    ...orpc.memory.facts.infiniteOptions({
      input: (page: number) => ({ memory, page }),
      initialPageParam: FACT_FIRST_PAGE,
      getNextPageParam: nextFactPage,
    }),
    retry: factRetry,
    meta: FACT_QUERY_META,
  });
  const found = useQuery({
    ...orpc.memory.searchFacts.queryOptions({ input: { memory, query: searched ?? "" } }),
    enabled: searched !== null,
    meta: FACT_QUERY_META,
  });

  if (facts.isError && isMemoryOff(facts.error)) return null;

  const shown = shownFacts(facts.data, found.data, searched);

  return (
    <section
      aria-labelledby={heading ? headingId : undefined}
      className="space-y-3"
      data-learned={memory}
    >
      {heading ? (
        <h2 id={headingId} className="px-4 text-footnote font-semibold text-ink-2">
          {heading}
        </h2>
      ) : null}
      <AddFact memory={memory} kind={kind} name={name} />
      {facts.isPending ? (
        <ListSkeleton />
      ) : facts.isError ? (
        <Problem error={facts.error} onRetry={() => void facts.refetch()} />
      ) : (
        <>
          <FactSearchForm
            id={`${headingId}-search`}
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
            <EmptyState>
              {searched !== null
                ? t("memory.learned.noResults", { query: searched })
                : t(`memory.learned.empty.${kind}`, { name })}
            </EmptyState>
          ) : (
            <ul className="flex flex-col gap-2" aria-live="polite">
              {shown.map((fact) => (
                <FactCard key={fact.id} memory={memory} fact={fact} />
              ))}
            </ul>
          )}
          {searched === null && facts.hasNextPage ? (
            <Button
              onClick={() => void facts.fetchNextPage()}
              busy={facts.isFetchingNextPage}
              className="mx-auto flex"
            >
              {t("memory.learned.older")}
            </Button>
          ) : null}
          <History memory={memory} />
        </>
      )}
    </section>
  );
}

/** Memory is off: what Bots keep without it, and for the owner the way to turn it on. */
export function MemoryOffState() {
  const { t } = useTranslation();
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  return (
    <EmptyState
      action={
        access.data?.superadmin ? (
          <Link to="/settings/memory" className={buttonVariants()}>
            {t("memory.company.turnOn")}
          </Link>
        ) : undefined
      }
    >
      {t("memory.company.off")}
    </EmptyState>
  );
}

function Problem({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { t } = useTranslation();
  const unreachable = error instanceof ORPCError && error.code === "SERVICE_UNAVAILABLE";
  return (
    <LoadError
      message={unreachable ? t("memory.learned.unreachable") : t("memory.learned.loadFailed")}
      onRetry={onRetry}
    />
  );
}

/**
 * Rereads every view of what memories hold after a change to them: the lists, a search, the
 * history and Settings' summary.
 */
export function rereadMemories(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: orpc.memory.facts.key() }),
    queryClient.invalidateQueries({ queryKey: orpc.memory.searchFacts.key() }),
    queryClient.invalidateQueries({ queryKey: orpc.memory.changes.key() }),
    queryClient.invalidateQueries({ queryKey: orpc.memory.summary.key() }),
  ]);
}

function useRefresh() {
  const queryClient = useQueryClient();
  return () => rereadMemories(queryClient);
}

/** Who made a recorded memory change, and what it did to its note. */
export function useChangeWords() {
  const { t } = useTranslation();
  const botName = useBotNames();
  return (change: MemoryChange) => ({
    who:
      change.actor.kind === "system"
        ? t("memory.learned.history.server")
        : change.actor.kind === "bot"
          ? botName(change.actor.id)
          : (change.actor.name ?? t("memory.learned.someone")),
    what: change.undoes
      ? ("undid" as const)
      : change.before === null
        ? ("added" as const)
        : change.after === null
          ? ("forgot" as const)
          : ("changed" as const),
  });
}

/** Undoes a change, saying so either way. */
function useUndo() {
  const { t } = useTranslation();
  const refresh = useRefresh();
  return async (change: string) => {
    try {
      await client.memory.undoChange({ id: change });
      toast(t("memory.learned.undone"));
    } catch (error) {
      toast.error(
        error instanceof ORPCError && error.code === "CHANGE_NOT_UNDOABLE"
          ? t("memory.learned.notLatest")
          : t("memory.learned.undoFailed"),
      );
    }
    await refresh();
  };
}

function AddFact({ memory, kind, name }: { memory: string; kind: LearnedKind; name?: string }) {
  const { t } = useTranslation();
  const id = useId();
  const refresh = useRefresh();
  const undo = useUndo();
  const [text, setText] = useState("");
  const [state, setState] = useState<"idle" | "saving" | "failed">("idle");
  const ready = text.trim().length > 0 && state !== "saving";
  const placeholder = t(`memory.learned.add.${kind}`, { name });

  const submit = async () => {
    if (!ready) return;
    setState("saving");
    try {
      const saved = await client.memory.saveFact({ memory, text });
      setText("");
      setState("idle");
      toast(t("memory.learned.added"), {
        action: { label: t("memory.undo"), onClick: () => void undo(saved.change) },
      });
      await refresh();
    } catch {
      setState("failed");
    }
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="relative">
        <label className="sr-only" htmlFor={id}>
          {placeholder}
        </label>
        <Input
          id={id}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            if (state === "failed") setState("idle");
          }}
          maxLength={2000}
          enterKeyHint="done"
          autoComplete="off"
          placeholder={placeholder}
          aria-describedby={state === "failed" ? `${id}-status` : undefined}
          aria-invalid={state === "failed" || undefined}
          className="pe-13"
        />
        <IconButton
          type="submit"
          variant="primary"
          size="sm"
          disabled={!ready}
          label={t("memory.learned.addSend")}
          className="absolute end-2 top-2 disabled:opacity-0"
        >
          <ArrowUp strokeWidth={2.25} aria-hidden />
        </IconButton>
      </div>
      {state === "failed" ? (
        <p
          id={`${id}-status`}
          role="alert"
          className="mt-2 flex items-center gap-1.5 px-4 text-footnote text-ink"
        >
          <CircleAlert className="size-3.5 text-danger" aria-hidden />
          {t("memory.learned.addFailed")}
        </p>
      ) : null}
    </form>
  );
}

/** Whom a Bot's fact is about: a person by name, a Bot by the roster's name, anyone else as such. */
function useAboutName() {
  const { t } = useTranslation();
  const botName = useBotNames();
  return (about: NonNullable<LearnedFact["about"]>) => {
    if (about.name) return about.name;
    if (about.key.startsWith("bot:")) return botName(about.key.slice(4));
    return t("memory.learned.someone");
  };
}

function FactCard({ memory, fact }: { memory: string; fact: LearnedFact }) {
  const { t } = useTranslation();
  const finePointer = useFinePointer();
  const refresh = useRefresh();
  const undo = useUndo();
  const aboutName = useAboutName();
  const [editing, setEditing] = useState(false);
  const [forgetting, setForgetting] = useState(false);
  const viewRef = useRef<HTMLButtonElement>(null);

  const forget = async () => {
    setForgetting(true);
    try {
      const { change } = await client.memory.forgetFact({ memory, id: fact.id });
      toast(t("memory.learned.forgotten"), {
        description: t("memory.learned.undoLater"),
        action: { label: t("memory.undo"), onClick: () => void undo(change) },
      });
      await refresh();
    } catch {
      setForgetting(false);
      toast.error(t("memory.learned.failed"));
    }
  };

  if (editing) {
    return (
      <li className="card ring-2 ring-focus-ring ring-inset">
        <FactEditor
          memory={memory}
          fact={fact}
          finePointer={finePointer}
          onDone={async (saved) => {
            setEditing(false);
            requestAnimationFrame(() => viewRef.current?.focus());
            if (saved) await refresh();
          }}
          onUndo={undo}
        />
      </li>
    );
  }

  return (
    <li className={`group relative card ${forgetting ? "opacity-50" : ""}`}>
      <button
        ref={viewRef}
        type="button"
        onClick={() => setEditing(true)}
        disabled={forgetting}
        data-fact
        className="block min-h-12 w-full rounded-xl py-3 ps-4 pe-13 text-start text-body whitespace-pre-wrap text-ink [overflow-wrap:anywhere] transition-colors duration-150 active:bg-fill-2 [@media(hover:hover)]:hover:bg-fill-2"
      >
        {fact.about ? (
          <span className="mb-0.5 block text-footnote text-ink-2">
            {t("memory.learned.about", { who: aboutName(fact.about) })}
          </span>
        ) : null}
        {fact.text}
      </button>
      <IconButton
        size="md"
        onClick={() => void forget()}
        disabled={forgetting}
        data-forget-fact
        label={t("memory.forget")}
        className={cn(
          "absolute end-1 top-1 text-ink-3",
          finePointer &&
            "opacity-0 transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100 focus-visible:opacity-100",
        )}
      >
        <X strokeWidth={2} aria-hidden />
      </IconButton>
    </li>
  );
}

function FactEditor({
  memory,
  fact,
  finePointer,
  onDone,
  onUndo,
}: {
  memory: string;
  fact: LearnedFact;
  finePointer: boolean;
  onDone: (saved: boolean) => void;
  onUndo: (change: string) => Promise<void>;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState(fact.text);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const empty = text.trim().length === 0;

  useEditField(ref, text);

  const save = async () => {
    if (saving || empty) return;
    if (text.trim() === fact.text) return onDone(false);
    setSaving(true);
    setFailed(false);
    try {
      const saved = await client.memory.editFact({ memory, id: fact.id, text });
      toast(t("memory.saved"), {
        action: { label: t("memory.undo"), onClick: () => void onUndo(saved.change) },
      });
      onDone(true);
    } catch {
      setFailed(true);
      setSaving(false);
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      if (!saving) onDone(false);
      return;
    }
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
    const submit = finePointer ? !event.shiftKey : event.metaKey || event.ctrlKey;
    if (!submit) return;
    event.preventDefault();
    void save();
  };

  const field = `fact-${fact.id}`;
  return (
    <form
      className="px-4 pt-3 pb-3"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <label className="sr-only" htmlFor={field}>
        {t("memory.editLabel")}
      </label>
      <textarea
        id={field}
        ref={ref}
        rows={1}
        value={text}
        maxLength={2000}
        disabled={saving}
        aria-invalid={failed || undefined}
        aria-describedby={failed ? `${field}-notice` : undefined}
        onChange={(event) => {
          setText(event.target.value);
          setFailed(false);
        }}
        onKeyDown={onKeyDown}
        className="block w-full resize-none bg-transparent text-body text-ink outline-none [overflow-wrap:anywhere] disabled:opacity-60"
      />
      {failed ? (
        <p
          id={`${field}-notice`}
          role="alert"
          className="mt-2 flex gap-1.5 text-footnote text-pretty text-ink"
        >
          <CircleAlert className="mt-px size-4 shrink-0 text-danger" aria-hidden />
          {t("memory.saveFailed")}
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
        <Button variant="quiet" onClick={() => onDone(false)} disabled={saving}>
          {t("memory.cancel")}
        </Button>
        <Button type="submit" variant="primary" disabled={empty} busy={saving}>
          {saving ? t("memory.saving") : t("memory.save")}
        </Button>
      </div>
    </form>
  );
}

/** The memory's latest changes by people and Bots, each latest one with its undo. */
function History({ memory }: { memory: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const changes = useQuery({
    ...orpc.memory.changes.queryOptions({ input: { memory } }),
    enabled: open,
    meta: { ownErrorState: true },
  });
  return (
    <details
      className="px-2 text-footnote text-ink-2"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="inline-flex min-h-11 cursor-pointer items-center rounded-lg px-2 font-medium text-ink-2 select-none hover:text-ink">
        {t("memory.learned.history.title")}
      </summary>
      {!open ? null : changes.isPending ? (
        <ListSkeleton rows={2} />
      ) : changes.isError ? (
        <Problem error={changes.error} onRetry={() => void changes.refetch()} />
      ) : changes.data.changes.length === 0 ? (
        <p className="px-2 pb-2">{t("memory.learned.history.empty")}</p>
      ) : (
        <ul className="mt-1 flex flex-col gap-1">
          {changes.data.changes.map((change) => (
            <ChangeRow key={change.id} change={change} />
          ))}
        </ul>
      )}
    </details>
  );
}

function ChangeRow({ change }: { change: MemoryChange }) {
  const { t } = useTranslation();
  const words = useRosterWords();
  const changeWords = useChangeWords();
  const undo = useUndo();
  const [busy, setBusy] = useState(false);
  const { who, what } = changeWords(change);
  const title = t(`memory.learned.history.${what}`, { who });
  const text = change.after ?? change.before ?? "";
  return (
    <li className="flex items-start gap-3 rounded-xl px-2 py-2">
      <div className="min-w-0 flex-1">
        <p className="text-subhead text-ink">{title}</p>
        <p className="mt-0.5 text-pretty [overflow-wrap:anywhere]">
          <span className={change.after === null ? "line-through" : undefined}>{text}</span>
        </p>
        <p className="mt-0.5 text-ink-3">{words.time(change.at, Date.now())}</p>
      </div>
      {change.undone ? (
        <span className="shrink-0 pt-0.5 text-ink-3">{t("memory.learned.history.undone")}</span>
      ) : change.undoable ? (
        <Button
          size="sm"
          busy={busy}
          onClick={async () => {
            setBusy(true);
            await undo(change.id);
            setBusy(false);
          }}
          data-action="undo-memory"
        >
          {t("memory.undo")}
          <span className="sr-only"> {title}</span>
        </Button>
      ) : null}
    </li>
  );
}
