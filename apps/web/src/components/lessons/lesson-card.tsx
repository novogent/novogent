import type { Lesson } from "@novogent/api/schemas/lessons";
import {
  differenceParts,
  lessonItemTitle,
  useBotOf,
  useLesson,
  useLessonDifference,
  useSourceWords,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { Segmented } from "@novogent/ui/components/segmented";
import { cn } from "@novogent/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { Check, GraduationCap, Lightbulb, NotebookPen, type LucideIcon } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { ListSkeleton, LoadError } from "@/components/states";

type Item = Lesson["items"][number];

const ICONS: Record<Item["kind"], LucideIcon> = {
  skill: GraduationCap,
  fact: Lightbulb,
  rule: NotebookPen,
};

/**
 * What a Bot took from what it was handed: each skill and fact with its source and an undo, the
 * rules that wait for a tick beside the sentence they come from, what it left out, and its
 * questions. `fallback` stands in where the lesson is somebody else's.
 */
export function LessonCard({
  id,
  botId,
  fallback,
}: {
  id: string;
  botId: string;
  fallback: ReactNode;
}) {
  const { t } = useTranslation();
  const { name } = useBotOf(botId);
  const words = useSourceWords();
  const { lesson, foreign, undo, undoing, rules } = useLesson(id, botId);
  if (lesson.isPending) return <ListSkeleton rows={2} />;
  if (foreign) return fallback;
  if (!lesson.data)
    return <LoadError message={t("lessons.card.failed")} onRetry={() => void lesson.refetch()} />;
  const { items, sources, leftOut, questions, recording } = lesson.data;
  const kept = items.filter(({ state }) => state !== "waits");
  const waiting = items.filter(({ state }) => state === "waits");
  // With one source its name stands above; with several each thing names its own.
  const placeOf = ({ source, place }: Item) => {
    const from = sources.length > 1 ? sources[source] : undefined;
    return [from ? words([from]) : null, place].filter(Boolean).join(", ");
  };
  return (
    <section
      aria-label={t("lessons.card.title", { name })}
      data-lesson={id}
      className="max-w-full space-y-4 card p-4"
    >
      <div>
        <h3 className="font-heading text-title">{t("lessons.card.title", { name })}</h3>
        <p className="text-footnote text-pretty text-ink-2 [overflow-wrap:anywhere]">
          {t("lessons.card.from", { sources: words(sources) })}
        </p>
      </div>
      {items.length === 0 ? (
        <p className="text-subhead text-pretty text-ink-2">{t("lessons.card.nothing")}</p>
      ) : null}
      {kept.length > 0 ? (
        <ul className="space-y-3">
          {kept.map((item) => (
            <KeptItem
              key={item.id}
              item={item}
              botId={botId}
              place={placeOf(item)}
              busy={undoing === item.id}
              disabled={undoing !== null}
              onUndo={() => undo(item.id)}
            />
          ))}
        </ul>
      ) : null}
      {waiting.length > 0 ? (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            rules.accept();
          }}
        >
          <div>
            <h4 className="text-subhead font-semibold">{t("lessons.card.rules")}</h4>
            <p className="text-footnote text-pretty text-ink-2">{t("lessons.card.rulesNote")}</p>
          </div>
          <ul>
            {waiting.map((item) => (
              <WaitingRule
                key={item.id}
                item={item}
                place={placeOf(item)}
                on={rules.ticked.has(item.id)}
                onTick={(on) => rules.tick(item.id, on)}
              />
            ))}
          </ul>
          <Segmented
            legend={t("rules.scope.label")}
            value={rules.scope}
            options={rules.scopes.map((value) => {
              const label =
                value === "bot" ? t("lessons.card.onlyBot", { name }) : t(`rules.scope.${value}`);
              return { value, label, name: label };
            })}
            onChange={rules.setScope}
          />
          <Button
            type="submit"
            variant="primary"
            busy={rules.accepting}
            disabled={rules.picked === 0}
            data-action="accept-rules"
          >
            {t("lessons.card.accept", { count: rules.picked })}
          </Button>
        </form>
      ) : null}
      {leftOut.length > 0 ? (
        <Lines title={t("lessons.card.left")}>
          {leftOut.map(({ what, why }) => (
            <li key={`${why}-${what}`} data-left={why}>
              {what} {t(`lessons.card.leftWhy.${why}`)}
            </li>
          ))}
        </Lines>
      ) : null}
      {questions.length > 0 ? (
        <Lines
          title={t("lessons.card.questions", { name })}
          footer={t("lessons.card.questionsNote")}
        >
          {questions.map((question) => (
            <li key={question} data-lesson-question>
              {question}
            </li>
          ))}
        </Lines>
      ) : null}
      {recording ? (
        <p data-recording={recording} className="text-footnote text-pretty text-ink-2">
          {t(`lessons.card.recording.${recording}`)}
        </p>
      ) : null}
    </section>
  );
}

function Lines({
  title,
  footer,
  children,
}: {
  title: string;
  footer?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1">
      <h4 className="text-subhead font-semibold">{title}</h4>
      <ul className="list-disc space-y-1 ps-5 text-subhead text-pretty [overflow-wrap:anywhere]">
        {children}
      </ul>
      {footer ? <p className="text-footnote text-pretty text-ink-2">{footer}</p> : null}
    </div>
  );
}

/** The sentence of the source, and where in it that stands. */
function Quote({ item, place }: { item: Item; place: string }) {
  if (!item.quote) return null;
  return (
    <blockquote
      dir="auto"
      className="mt-1 border-s-2 border-line-strong ps-3 text-footnote text-pretty text-ink-2 [overflow-wrap:anywhere]"
    >
      {item.quote}
      {place ? <cite className="block not-italic">{place}</cite> : null}
    </blockquote>
  );
}

function KeptItem({
  item,
  botId,
  place,
  busy,
  disabled,
  onUndo,
}: {
  item: Item;
  botId: string;
  place: string;
  busy: boolean;
  disabled: boolean;
  onUndo: () => void;
}) {
  const { t } = useTranslation();
  const [comparing, setComparing] = useState(false);
  const Icon = ICONS[item.kind];
  const undone = item.state === "undone";
  const title = lessonItemTitle(item) ?? t("lessons.card.factGone");
  const about = [
    t(`lessons.card.${item.kind}`),
    ...(undone ? [t("lessons.card.undone")] : item.changed ? [t("lessons.card.changed")] : []),
    // The quote names the place itself.
    ...(place && !item.quote ? [place] : []),
  ].join(" · ");
  return (
    <li
      data-learned={item.kind}
      data-state={item.state}
      className="flex items-start gap-3 not-first:separator-t not-first:pt-3"
    >
      <span className="grid size-8 flex-none place-items-center rounded-md bg-fill-1">
        <Icon aria-hidden className="size-4" strokeWidth={2} />
      </span>
      <div className="min-w-0 flex-1">
        <p
          className={cn(
            "text-subhead font-medium text-pretty [overflow-wrap:anywhere]",
            undone && "text-ink-2 line-through",
          )}
        >
          {title}
        </p>
        <p className="text-footnote text-ink-2">{about}</p>
        <Quote item={item} place={place} />
        {undone ? null : (
          <div className="mt-2 flex flex-wrap gap-2">
            {item.kind === "skill" && item.title ? (
              <Link
                to="/bots/$botId/abilities"
                params={{ botId }}
                search={{ skill: item.title }}
                className={buttonVariants({ size: "sm" })}
              >
                {t("lessons.card.see")}
              </Link>
            ) : null}
            {item.changed ? (
              <Button size="sm" onClick={() => setComparing(true)} data-action="lesson-difference">
                {t("lessons.card.difference")}
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="quiet"
              busy={busy}
              disabled={disabled}
              aria-label={t("lessons.card.undoLabel", { title })}
              onClick={onUndo}
              data-action="lesson-undo"
            >
              {t("lessons.card.undo")}
            </Button>
          </div>
        )}
      </div>
      {item.changed ? (
        <Sheet
          open={comparing}
          onOpenChange={setComparing}
          width="wide"
          title={t("lessons.difference.title")}
          description={title}
        >
          <Difference item={item.id} open={comparing} />
        </Sheet>
      ) : null}
    </li>
  );
}

function WaitingRule({
  item,
  place,
  on,
  onTick,
}: {
  item: Item;
  place: string;
  on: boolean;
  onTick: (on: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <li
      data-learned="rule"
      data-state="waits"
      className="flex items-start gap-1 py-1.5 not-first:separator-t"
    >
      <label className="relative -ms-2 grid size-11 shrink-0 cursor-pointer place-items-center rounded-full has-focus-visible:outline-2 has-focus-visible:outline-focus-ring">
        <input
          type="checkbox"
          className="peer sr-only"
          checked={on}
          onChange={(event) => onTick(event.target.checked)}
          aria-label={t("lessons.card.tick", { title: item.title ?? "" })}
        />
        <span
          aria-hidden
          className={cn(
            "grid size-6 place-items-center rounded-full transition-colors",
            on ? "bg-accent text-accent-ink" : "ring-[1.5px] ring-line-strong ring-inset",
          )}
        >
          {on ? <Check className="size-4" strokeWidth={2.75} /> : null}
        </span>
      </label>
      <div className="min-w-0 flex-1 py-2.5">
        <p className="text-subhead font-medium text-pretty [overflow-wrap:anywhere]">
          {item.title}
        </p>
        {item.readWhen ? (
          <p className="text-footnote text-pretty text-ink-2">{item.readWhen}</p>
        ) : null}
        <p className="mt-0.5 text-subhead text-pretty whitespace-pre-line [overflow-wrap:anywhere]">
          {item.text}
        </p>
        <Quote item={item} place={place} />
      </div>
    </li>
  );
}

function Difference({ item, open }: { item: string; open: boolean }) {
  const { t } = useTranslation();
  const difference = useLessonDifference(item, open);
  if (difference.isPending) return <ListSkeleton rows={4} />;
  if (difference.isError)
    return (
      <LoadError
        message={t("lessons.difference.failed")}
        onRetry={() => void difference.refetch()}
      />
    );
  const { lines, files } = difference.data;
  return (
    <div className="space-y-3">
      <ol
        // A Bot's own text, shown as text and never as markup.
        dir="auto"
        data-lesson-lines
        className="overflow-hidden rounded-xl bg-sunken py-2 text-footnote leading-relaxed"
      >
        {differenceParts(lines).map((part, at) =>
          part.kind === "same" ? (
            <li key={at} className="px-4 py-1 text-ink-2">
              {t("lessons.difference.same", { count: part.count })}
            </li>
          ) : (
            <li
              key={at}
              data-line={part.line.is}
              className={cn(
                "flex gap-2 px-4 whitespace-pre-wrap [overflow-wrap:anywhere]",
                part.line.is === "added" && "bg-success-soft",
                part.line.is === "removed" && "bg-danger-soft",
              )}
            >
              <span aria-hidden className="w-3 flex-none text-ink-2">
                {part.line.is === "added" ? "+" : part.line.is === "removed" ? "−" : ""}
              </span>
              {part.line.is === "same" ? null : (
                <span className="sr-only">{t(`lessons.difference.${part.line.is}`)}: </span>
              )}
              <span className="min-w-0 flex-1">{part.line.text}</span>
            </li>
          ),
        )}
      </ol>
      {files.length > 0 ? (
        <p className="text-footnote text-pretty text-ink-2 [overflow-wrap:anywhere]">
          {t("lessons.difference.files", { files: files.join(", ") })}
        </p>
      ) : null}
    </div>
  );
}
