import { readableLine, runOfResult, type TimelineEntry } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { AlarmClock, ChevronRight, MessageSquareQuote, Play, TriangleAlert } from "lucide-react";

import { useRunAgain, waitingOn } from "@/components/routines/run-detail";

import { usePanelRun, useChatRuns } from "./panel-run";
import { TurnView, type TurnContext } from "./turn";

type Result = Extract<TimelineEntry, { kind: "routine" }>;
type Turn = Extract<TimelineEntry, { kind: "turn" }>;

const clock = (at: number, language: string) =>
  new Date(at).toLocaleTimeString(language, { hour: "2-digit", minute: "2-digit" });

/**
 * A routine's result in its Bot's chat, as one card: the routine, when it ended and how, the
 * result's first words, and what it waits on the person for. Pressed, it opens the whole run beside
 * the chat. For a routine the Bot reviews, the Bot's review sits inside the card rather than as a
 * message of its own; a failed run offers to run it again, and a result the Bot never read can be
 * quoted into the message being written, so the Bot gets it.
 */
export function RoutineResult({
  entry,
  review,
  ctx,
  latest,
  dimmed,
}: {
  entry: Result;
  review: Turn | undefined;
  ctx: TurnContext;
  latest: boolean;
  dimmed: boolean;
}) {
  const { t, i18n } = useTranslation();
  const runs = useChatRuns();
  const openRun = usePanelRun();
  const again = useRunAgain();
  const run = runOfResult(entry, runs);
  const failed = run?.outcome === "failed";
  const waiting = waitingOn(run);
  const at = run ? (run.endedAt ?? run.startedAt ?? entry.at) : entry.at;
  const headline = entry.text ? readableLine(entry.text) : "";
  const summary =
    headline || (failed && run?.reason ? t("chat.run.reason", { reason: run.reason }) : "");
  const time = at === null ? null : clock(at, i18n.language);
  const ask =
    !entry.reviewed && entry.text && ctx.onQuote
      ? () =>
          ctx.onQuote?.(
            `${t("chat.run.askIntro", { routine: entry.name, time: time ?? "" })}\n\n${entry.text}`,
          )
      : null;
  const open = openRun
    ? () =>
        openRun({
          key: entry.id,
          name: entry.name,
          at,
          text: entry.text,
          ...(run ? { run } : {}),
        })
    : null;

  const head = (
    <>
      <span className="flex items-center gap-2 text-footnote text-ink-2">
        {failed ? (
          <TriangleAlert
            className="size-3.5 flex-none text-danger"
            strokeWidth={2.25}
            aria-hidden
          />
        ) : (
          <AlarmClock className="size-3.5 flex-none" aria-hidden />
        )}
        <span className="min-w-0 truncate font-medium text-ink">{entry.name}</span>
        {time && at !== null ? (
          <time dateTime={new Date(at).toISOString()} className="flex-none tabular-nums">
            {time}
          </time>
        ) : null}
        <span className="ms-auto flex flex-none items-center gap-1.5">
          {failed ? (
            <span className="rounded-full bg-danger-soft px-2 py-0.5 text-caption font-medium text-ink">
              {t("chat.run.failed")}
            </span>
          ) : null}
          {open ? <ChevronRight className="size-4 text-ink-3" aria-hidden /> : null}
        </span>
      </span>
      {summary ? (
        <span className="mt-1.5 line-clamp-2 text-subhead text-pretty">{summary}</span>
      ) : run && !failed ? (
        <span className="mt-1.5 block text-subhead text-ink-2">{t("chat.run.noResult")}</span>
      ) : null}
      {waiting > 0 ? (
        <span className="mt-2.5 inline-flex rounded-full bg-warning-soft px-2.5 py-0.5 text-footnote font-medium text-ink">
          {t("chat.run.needsYou", { count: waiting })}
        </span>
      ) : null}
    </>
  );

  return (
    <article
      data-routine-result={entry.name}
      aria-label={entry.name}
      className={cn(
        "card transition-opacity",
        failed && "ring-1 ring-danger ring-inset",
        dimmed && "opacity-40",
      )}
    >
      {open ? (
        // The card's own words name the button (WCAG 2.5.3); the hint only follows them.
        <button
          type="button"
          onClick={open}
          className="block w-full rounded-xl px-4 pt-3.5 pb-3 text-start transition-colors duration-100 hover:bg-fill-1"
        >
          {head}
          <span className="sr-only">{t("chat.run.details")}</span>
        </button>
      ) : (
        <div className="px-4 pt-3.5 pb-3">{head}</div>
      )}
      {review ? (
        <section
          aria-label={t("chat.run.review", { name: ctx.botName })}
          className="hairline-t px-4 pt-3 pb-2"
        >
          <h3 className="mb-2 text-footnote font-semibold text-ink-2">
            {t("chat.run.review", { name: ctx.botName })}
          </h3>
          <TurnView turn={review} ctx={ctx} latest={latest} />
        </section>
      ) : null}
      {(failed && run) || ask ? (
        <div className="flex flex-wrap gap-2 px-3 pb-3">
          {failed && run ? (
            <Button
              size="sm"
              data-action="run-again"
              icon={<Play strokeWidth={2.5} aria-hidden />}
              busy={again.pending(run)}
              onClick={() => again.start(run)}
            >
              {t("chat.run.runAgain")}
            </Button>
          ) : null}
          {ask ? (
            <Button
              size="sm"
              variant="quiet"
              data-action="ask"
              icon={<MessageSquareQuote strokeWidth={2} aria-hidden />}
              onClick={ask}
            >
              {t("chat.run.ask")}
            </Button>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
