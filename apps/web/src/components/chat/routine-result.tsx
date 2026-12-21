import { messageClock, runOfResult, type TimelineEntry } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { ChevronRight, MessageSquareQuote, Play } from "lucide-react";
import { useId, useState } from "react";

import { useRunAgain, waitingOn } from "@/components/routines/run-detail";
import { RunDial } from "@/components/routines/run-dial";

import { usePanelRun, useChatRuns } from "./panel-run";
import { ResultPeek } from "./result-peek";
import { TurnView, type TurnContext } from "./turn";
import { useChatWords } from "./words";

type Result = Extract<TimelineEntry, { kind: "routine" }>;
type Turn = Extract<TimelineEntry, { kind: "turn" }>;

/**
 * A routine's result in its Bot's chat, as one card: a clock face at the time it landed beside the
 * routine's name, the top of the result as the Bot wrote it, and what it waits on the person for.
 * Pressed anywhere, it opens the whole run beside the chat. For a routine the Bot reviews, the
 * Bot's review sits inside the card rather than as a message of its own; a failed run offers to run
 * it again, and a result the Bot never read can be quoted into the message being written, so the
 * Bot gets it.
 */
export function RoutineResult({
  entry,
  review,
  timed,
  ctx,
  latest,
  dimmed,
}: {
  entry: Result;
  review: Turn | undefined;
  /** False right under a time header, which already says when. */
  timed: boolean;
  ctx: TurnContext;
  latest: boolean;
  dimmed: boolean;
}) {
  const { t, i18n } = useTranslation();
  const { duration } = useChatWords();
  const titleId = useId();
  const [cut, setCut] = useState(false);
  const runs = useChatRuns();
  const openRun = usePanelRun();
  const again = useRunAgain();
  const run = runOfResult(entry, runs);
  const failed = run?.outcome === "failed";
  const waiting = waitingOn(run);
  const at = run ? (run.endedAt ?? run.startedAt ?? entry.at) : entry.at;
  const time = at === null ? null : messageClock(at, i18n.language);
  const took =
    run?.startedAt != null && run.endedAt != null && run.endedAt > run.startedAt
      ? t("chat.run.took", { duration: duration((run.endedAt - run.startedAt) / 1000) })
      : null;
  const line = failed
    ? run.reason
      ? t("chat.run.reason", { reason: run.reason })
      : null
    : run
      ? t("chat.run.noResult")
      : null;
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

  return (
    <article
      data-routine-result={entry.name}
      aria-labelledby={titleId}
      className={cn(
        "relative card flex flex-col gap-3.5 p-4 transition-[opacity,background-color] duration-100 has-[[data-action=open-run]:hover]:bg-elevated-hover",
        dimmed && "opacity-40",
      )}
    >
      <header className="flex items-center gap-3">
        <RunDial at={at} failed={failed} />
        <div className="min-w-0 flex-1">
          <h3 id={titleId} className="line-clamp-2 font-heading text-title break-words">
            {entry.name}
          </h3>
          <p className="truncate text-footnote text-ink-2 tabular-nums">
            {t("chat.run.kind")}
            {timed && at !== null ? (
              <>
                {" · "}
                <time dateTime={new Date(at).toISOString()}>{time}</time>
              </>
            ) : null}
            {took ? ` · ${took}` : null}
          </p>
        </div>
        {failed ? (
          <span className="flex-none rounded-full bg-danger-soft px-2.5 py-0.5 text-footnote font-medium text-ink">
            {t("chat.run.failed")}
          </span>
        ) : null}
      </header>

      {entry.text ? (
        <ResultPeek
          text={entry.text}
          at={at}
          cut={cut}
          onCut={setCut}
          short={review !== undefined}
        />
      ) : line ? (
        <p className="text-subhead text-pretty break-words text-ink-2">{line}</p>
      ) : null}

      {waiting > 0 ? (
        <p className="w-fit rounded-full bg-warning-soft px-2.5 py-0.5 text-footnote font-medium text-ink">
          {t("chat.run.needsYou", { count: waiting })}
        </p>
      ) : null}

      {review ? (
        <section
          aria-label={t("chat.run.review", { name: ctx.botName })}
          className="relative z-1 hairline-t pt-3.5"
        >
          <h4 className="mb-2 text-footnote font-semibold text-ink-2">
            {t("chat.run.review", { name: ctx.botName })}
          </h4>
          <TurnView turn={review} ctx={ctx} latest={latest} />
        </section>
      ) : null}

      {(failed && run) || ask || open ? (
        <div className="flex flex-wrap items-center gap-2">
          {failed && run ? (
            <Button
              size="sm"
              data-action="run-again"
              icon={<Play strokeWidth={2.5} aria-hidden />}
              busy={again.pending(run)}
              onClick={() => again.start(run)}
              className="z-1"
            >
              {t("chat.run.runAgain")}
            </Button>
          ) : null}
          {ask ? (
            <Button
              size="sm"
              data-action="ask"
              icon={<MessageSquareQuote strokeWidth={2} aria-hidden />}
              onClick={ask}
              className="z-1"
            >
              {t("chat.run.ask")}
            </Button>
          ) : null}
          {open ? (
            // Its press covers the card, so it takes no press scale: a transform would shrink the
            // covered area under the pointer and lose the click.
            <button
              type="button"
              data-action="open-run"
              aria-describedby={titleId}
              onClick={open}
              className="ms-auto inline-flex h-control-sm items-center gap-1 text-footnote font-medium text-ink-2 outline-none after:absolute after:inset-0 after:rounded-3xl focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-focus-ring"
            >
              {cut ? t("chat.run.readFull") : t("chat.run.details")}
              <ChevronRight className="size-4 flex-none text-ink-3" aria-hidden />
            </button>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
