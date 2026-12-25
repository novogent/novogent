import type { LearnedFact, ReplyFact } from "@novogent/api/schemas/memory";
import type { NotesOfReply } from "@novogent/core";
import {
  useDayName,
  useFactOrigin,
  useFactsFailure,
  useForgetFact,
  useReplyFacts,
  useUndoWrote,
  useWroteWords,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { useState } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { FactEditor } from "@/components/memory/learned-facts";
import { useFinePointer } from "@/components/memory/use-fine-pointer";
import { useRosterWords } from "@/components/roster/words";
import { EmptyState, ListSkeleton, LoadError, Notice } from "@/components/states";
import { useBotNames } from "@/lib/use-bot-names";

/** The facts behind the memory lines of one reply, each to correct or forget where it is kept. */
export function MemorySheet({
  open,
  onOpenChange,
  kind,
  botName,
  ...rest
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  replyId: string;
  botName: string;
  kind: "used" | "wrote";
  wrote: NotesOfReply["wrote"];
  notes: readonly string[];
  /** An undo came after a later change of the fact. */
  late: boolean;
}) {
  const { t } = useTranslation();
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={t(`chat.memory.title.${kind}`, { name: botName })}
      description={t(`chat.memory.note.${kind}`, { name: botName })}
    >
      <Facts {...rest} botName={botName} onDone={() => onOpenChange(false)} />
    </Sheet>
  );
}

function Facts({
  replyId,
  botName,
  wrote,
  notes,
  late,
  onDone,
}: {
  replyId: string;
  botName: string;
  wrote: NotesOfReply["wrote"];
  notes: readonly string[];
  late: boolean;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const failure = useFactsFailure("learned");
  const { facts, again } = useReplyFacts(replyId, notes);
  if (facts.isPending) return <ListSkeleton rows={2} />;
  if (facts.isError)
    return <LoadError message={failure(facts.error)} onRetry={() => void facts.refetch()} />;
  return (
    <div className="flex flex-col gap-3" data-memory-facts>
      {late ? <Notice>{t("chat.memory.late")}</Notice> : null}
      {facts.data.facts.length === 0 ? <EmptyState>{t("chat.memory.none")}</EmptyState> : null}
      <ul className="flex flex-col gap-2">
        {facts.data.facts.map((each) => (
          <FactRow
            key={`${each.note} ${each.key}`}
            each={each}
            change={wrote.find(({ id }) => id === each.note)}
          />
        ))}
      </ul>
      {again ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="min-w-0 flex-1 basis-52 text-footnote text-pretty text-ink-2">
            {t("chat.memory.againNote", { name: botName })}
          </p>
          <Button
            variant="primary"
            data-action="answer-again"
            onClick={() => {
              onDone();
              again();
            }}
          >
            {t("chat.memory.again")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function FactRow({
  each,
  change,
}: {
  each: ReplyFact;
  change: NotesOfReply["wrote"][number] | undefined;
}) {
  const { t } = useTranslation();
  const words = useRosterWords();
  const wroteWords = useWroteWords();
  const dayName = useDayName();
  const { place, who } = useFactOrigin(useBotNames())(each);
  const [editing, setEditing] = useState(false);
  const [late, setLate] = useState(false);
  // What was forgotten here comes back from here: a notice under an open sheet cannot be pressed.
  const [back, setBack] = useState<(() => void) | null>(null);
  const finePointer = useFinePointer();
  const { busy, undo } = useUndoWrote(() => setLate(true));
  const { fact, memory } = each;

  if (!fact)
    return (
      <li className="card flex flex-wrap items-center gap-2 px-4 py-3" data-reply-fact="forgotten">
        <p className="min-w-0 flex-1 text-subhead text-ink-2">
          {change ? wroteWords(change) : t("chat.memory.forgotten")}
        </p>
        {back ? (
          <Button
            size="sm"
            onClick={() => {
              back();
              setBack(null);
            }}
          >
            {t("memory.undo")}
          </Button>
        ) : change?.state === "latest" ? (
          <Button size="sm" busy={busy !== null} onClick={() => undo(change.change)}>
            {t("memory.undo")}
          </Button>
        ) : null}
      </li>
    );
  if (editing)
    return (
      <li className="card ring-2 ring-focus-ring ring-inset">
        <FactEditor
          memory={memory}
          fact={fact}
          finePointer={finePointer}
          onDone={() => setEditing(false)}
        />
      </li>
    );
  return (
    <li className="card px-4 py-3" data-reply-fact="held">
      <p className="text-body text-pretty text-ink [overflow-wrap:anywhere]">{fact.text}</p>
      <p className="mt-1 text-footnote text-pretty text-ink-2">
        {place}
        {" · "}
        {who}
        {" · "}
        {words.time(Date.parse(fact.createdAt), Date.now())}
        {fact.until ? ` · ${t("memory.learned.until", { day: dayName(fact.until) })}` : null}
      </p>
      {late ? (
        <p role="alert" className="mt-1 text-footnote text-pretty text-ink">
          {t("chat.memory.late")}
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" onClick={() => setEditing(true)} data-action="correct-fact">
          {t("chat.memory.correct")}
          <span className="sr-only"> {fact.text}</span>
        </Button>
        <ForgetButton memory={memory} fact={fact} onForgotten={(undoIt) => setBack(() => undoIt)} />
        {change?.state === "latest" ? (
          <Button
            size="sm"
            variant="quiet"
            busy={busy !== null}
            onClick={() => undo(change.change)}
          >
            {t("memory.undo")}
            <span className="sr-only"> {wroteWords(change)}</span>
          </Button>
        ) : null}
      </div>
    </li>
  );
}

function ForgetButton({
  memory,
  fact,
  onForgotten,
}: {
  memory: string;
  fact: LearnedFact;
  onForgotten: (undo: () => void) => void;
}) {
  const { t } = useTranslation();
  const { forgetting, forget } = useForgetFact(memory, fact, onForgotten);
  return (
    <Button size="sm" busy={forgetting} onClick={forget} data-action="forget-reply-fact">
      {t("chat.memory.forget")}
      <span className="sr-only"> {fact.text}</span>
    </Button>
  );
}
