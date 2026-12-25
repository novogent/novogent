import type { LearnedFact, MemoryChange } from "@novogent/api/schemas/memory";
import {
  type LearnedKind,
  useAboutName,
  useAddFact,
  useDayName,
  useEndedFacts,
  useSettleFact,
  useChangeWords as useChangeWordsWith,
  useEditFact,
  useFactsFailure,
  useForgetFact,
  useLearnedFacts,
  useMemoryChanges,
  useSharedFacts,
  useUndoMemoryChange,
} from "@novogent/core/queries";
import { dayKey } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton, buttonVariants } from "@novogent/ui/components/button";
import { Input } from "@novogent/ui/components/field";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowUp, CircleAlert, X } from "lucide-react";
import { useId, useRef, useState, type KeyboardEvent } from "react";
import { toast } from "sonner";

import { DateField } from "@/components/date-field";
import { useRosterWords } from "@/components/roster/words";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";
import { useBotNames } from "@/lib/use-bot-names";
import { orpc } from "@/utils/orpc";

import { FactSearchForm } from "./fact-search";
import { useEditField } from "./use-edit-field";
import { useFinePointer } from "./use-fine-pointer";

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
  const headingId = useId();
  const { search, facts, found, off, shown } = useLearnedFacts(memory);
  const { searched } = search;

  if (off) return null;

  return (
    <section
      aria-labelledby={heading ? headingId : undefined}
      className="space-y-3"
      data-learned={memory}
    >
      {heading ? (
        <h2 id={headingId} className="px-1 text-footnote font-medium text-ink-2">
          {heading}
        </h2>
      ) : null}
      <AddFact memory={memory} kind={kind} name={name} />
      {kind === "company" || kind === "team" ? <RecentlyLearned memory={memory} /> : null}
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
          <Ended memory={memory} />
          <History memory={memory} />
        </>
      )}
    </section>
  );
}

/** How many shared sentences show before the rest are asked for. */
const RECENT = 5;

/** What people let the others know from a chat of their own, newest first, with who said it. */
function RecentlyLearned({ memory }: { memory: string }) {
  const { t } = useTranslation();
  const id = useId();
  const words = useRosterWords();
  const shares = useSharedFacts(memory);
  const [all, setAll] = useState(false);
  if (shares.length === 0) return null;
  return (
    <section aria-labelledby={id} className="card px-4 py-3" data-recently-learned>
      <h3 id={id} className="text-footnote font-medium text-ink-2">
        {t("memory.shares.recent")}
      </h3>
      <ul className="mt-2 flex flex-col gap-3">
        {(all ? shares : shares.slice(0, RECENT)).map((share) => (
          <li key={share.id}>
            <p className="text-subhead text-pretty [overflow-wrap:anywhere]">{share.text}</p>
            <p className="mt-0.5 text-footnote text-ink-2">
              {[
                share.author,
                words.time(share.at, Date.now()),
                ...(share.changed ? [t("memory.shares.recentChanged")] : []),
              ].join(" · ")}
            </p>
            {share.fact === null ? (
              <p className="mt-0.5 text-footnote text-pretty text-ink-2 [overflow-wrap:anywhere]">
                {share.replaces
                  ? t("memory.shares.recentWaiting", { text: share.replaces })
                  : t("memory.shares.recentWaits")}
              </p>
            ) : null}
          </li>
        ))}
      </ul>
      {!all && shares.length > RECENT ? (
        <Button size="sm" className="mt-3" onClick={() => setAll(true)}>
          {t("memory.learned.older")}
        </Button>
      ) : null}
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
  return <LoadError message={useFactsFailure("learned")(error)} onRetry={onRetry} />;
}

/** Who made a recorded memory change, and what it did to its note. */
export const useChangeWords = () => useChangeWordsWith(useBotNames());

function AddFact({ memory, kind, name }: { memory: string; kind: LearnedKind; name?: string }) {
  const { t } = useTranslation();
  const id = useId();
  const { text, setText, ready, failed, save } = useAddFact(memory);
  const placeholder = t(`memory.learned.add.${kind}`, { name });

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <div className="relative">
        <label className="sr-only" htmlFor={id}>
          {placeholder}
        </label>
        <Input
          id={id}
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={2000}
          enterKeyHint="done"
          autoComplete="off"
          placeholder={placeholder}
          aria-describedby={failed ? `${id}-status` : undefined}
          aria-invalid={failed || undefined}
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
      {failed ? (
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

function FactCard({ memory, fact }: { memory: string; fact: LearnedFact }) {
  const { t } = useTranslation();
  const finePointer = useFinePointer();
  const aboutName = useAboutName(useBotNames());
  const dayName = useDayName();
  const { busy, settle } = useSettleFact(memory, fact);
  const [editing, setEditing] = useState(false);
  const viewRef = useRef<HTMLButtonElement>(null);
  const { forgetting, forget } = useForgetFact(memory, fact, (undo) =>
    toast(t("memory.learned.forgotten"), {
      description: t("memory.learned.undoLater"),
      action: { label: t("memory.undo"), onClick: undo },
    }),
  );

  if (editing) {
    return (
      <li className="card ring-2 ring-focus-ring ring-inset">
        <FactEditor
          memory={memory}
          fact={fact}
          finePointer={finePointer}
          onDone={() => {
            setEditing(false);
            requestAnimationFrame(() => viewRef.current?.focus());
          }}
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
        {fact.until && !fact.asks ? (
          <span className="mt-0.5 block text-footnote text-ink-2" data-until={fact.until}>
            {t(fact.guessed ? "memory.learned.untilGuessed" : "memory.learned.until", {
              day: dayName(fact.until),
            })}
          </span>
        ) : null}
      </button>
      {fact.until && fact.asks ? (
        <div className="flex flex-wrap items-center gap-2 px-4 pb-3" data-asks-end>
          <p className="min-w-0 flex-1 basis-48 text-footnote text-pretty text-ink-2">
            {t("memory.learned.asksEnd", { day: dayName(fact.until) })}
          </p>
          <Button size="sm" busy={busy === "keep"} onClick={() => settle("keep")}>
            {t("memory.learned.stillTrue")}
          </Button>
          <Button size="sm" busy={busy === "end"} onClick={() => settle("end")}>
            {t("memory.learned.isOver")}
          </Button>
        </div>
      ) : null}
      <IconButton
        size="md"
        onClick={forget}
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

/** A fact's words and last day, changed in place; `onDone` leaves the editor. */
export function FactEditor({
  memory,
  fact,
  finePointer,
  onDone,
}: {
  memory: string;
  fact: LearnedFact;
  finePointer: boolean;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { text, setText, until, setUntil, empty, saving, failed, save } = useEditFact(
    memory,
    fact,
    onDone,
  );
  const ref = useRef<HTMLTextAreaElement>(null);

  useEditField(ref, text);

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      if (!saving) onDone();
      return;
    }
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
    const submit = finePointer ? !event.shiftKey : event.metaKey || event.ctrlKey;
    if (!submit) return;
    event.preventDefault();
    save();
  };

  const field = `fact-${fact.id}`;
  return (
    <form
      className="px-4 pt-3 pb-3"
      onSubmit={(event) => {
        event.preventDefault();
        save();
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
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
        className="block w-full resize-none bg-transparent text-body text-ink outline-none [overflow-wrap:anywhere] disabled:opacity-60"
      />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {until ? (
          <>
            <span id={`${field}-until`} className="text-footnote text-ink-2">
              {t("memory.learned.lastDay")}
            </span>
            <DateField
              labelledBy={`${field}-until`}
              value={until}
              onChange={setUntil}
              className="h-11 min-w-44 flex-1 rounded-full px-3.5"
            />
            <Button size="sm" variant="quiet" onClick={() => setUntil(null)} disabled={saving}>
              {t("memory.learned.noLastDay")}
            </Button>
          </>
        ) : (
          <Button
            size="sm"
            onClick={() => setUntil(dayKey(Date.now()))}
            disabled={saving}
            data-action="add-last-day"
          >
            {t("memory.learned.addLastDay")}
          </Button>
        )}
      </div>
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
        <Button variant="quiet" onClick={onDone} disabled={saving}>
          {t("memory.cancel")}
        </Button>
        <Button type="submit" variant="primary" disabled={empty} busy={saving}>
          {saving ? t("memory.saving") : t("memory.save")}
        </Button>
      </div>
    </form>
  );
}

/** The facts whose last day has passed, each to bring back or remove; nothing while there is none. */
function Ended({ memory }: { memory: string }) {
  const { t } = useTranslation();
  const ended = useEndedFacts(memory);
  const facts = ended.data?.facts ?? [];
  if (facts.length === 0) return null;
  return (
    <details className="px-2 text-footnote text-ink-2" data-ended>
      <summary className="inline-flex min-h-11 cursor-pointer items-center rounded-lg px-2 font-medium text-ink-2 select-none hover:text-ink">
        {t("memory.learned.ended.title", { count: facts.length })}
      </summary>
      <p className="px-2 pb-1 text-pretty">{t("memory.learned.ended.note")}</p>
      <ul className="mt-1 flex flex-col gap-1">
        {facts.map((fact) => (
          <EndedRow key={fact.id} memory={memory} fact={fact} />
        ))}
      </ul>
    </details>
  );
}

function EndedRow({ memory, fact }: { memory: string; fact: LearnedFact }) {
  const { t } = useTranslation();
  const dayName = useDayName();
  const { busy, settle } = useSettleFact(memory, fact);
  const { forgetting, forget } = useForgetFact(memory, fact, (undo) =>
    toast(t("memory.learned.forgotten"), {
      description: t("memory.learned.undoLater"),
      action: { label: t("memory.undo"), onClick: undo },
    }),
  );
  return (
    <li className="flex flex-wrap items-center gap-2 rounded-xl px-2 py-2">
      <div className="min-w-0 flex-1 basis-52">
        <p className="text-subhead text-pretty text-ink [overflow-wrap:anywhere]">{fact.text}</p>
        {fact.until ? (
          <p className="mt-0.5 text-ink-2">
            {t("memory.learned.ended.on", { day: dayName(fact.until) })}
          </p>
        ) : null}
      </div>
      <Button
        size="sm"
        busy={busy === "keep"}
        onClick={() => settle("keep")}
        data-action="bring-back"
      >
        {t("memory.learned.ended.bringBack")}
        <span className="sr-only"> {fact.text}</span>
      </Button>
      <Button size="sm" variant="quiet" busy={forgetting} onClick={forget}>
        {t("memory.learned.ended.remove")}
        <span className="sr-only"> {fact.text}</span>
      </Button>
    </li>
  );
}

/** The memory's latest changes by people and Bots, each latest one with its undo. */
function History({ memory }: { memory: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const changes = useMemoryChanges(memory, open);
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
  const dayName = useDayName();
  const undo = useUndoMemoryChange();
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
        {change.until ? (
          <p className="mt-0.5">{t("memory.learned.until", { day: dayName(change.until) })}</p>
        ) : null}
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
