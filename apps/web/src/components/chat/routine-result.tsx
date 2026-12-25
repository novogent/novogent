import {
  clockRange,
  messageClock,
  routineHue,
  runOfResult,
  type TimelineEntry,
} from "@novogent/core";
import { waitingOn, useRunAgain, useRunWords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { MessageSquareQuote, Play } from "lucide-react";
import { useId, useState } from "react";

import { usePanelRun, useChatRuns } from "./panel-run";
import { ResultPeek } from "./result-peek";
import { RunClock } from "./run-clock";
import { TurnView, type TurnContext } from "./turn";
import { useChatWords } from "./words";

type Result = Extract<TimelineEntry, { kind: "routine" }>;
type Turn = Extract<TimelineEntry, { kind: "turn" }>;

/**
 * A routine's result in its Bot's chat, as one card: its name beside a short stripe in the
 * routine's own colour, when it ran in words and on a small clock, the top of the result as the
 * Bot wrote it, and what it waits on the person for.
 * Pressed anywhere, it opens the whole run beside the chat. For a routine the Bot reviews, the
 * Bot's review sits inside the card rather than as a message of its own; a failed run offers to run
 * it again, and a result the Bot never read can be quoted into the message being written, so the
 * Bot gets it.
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
  const { duration } = useChatWords();
  const titleId = useId();
  const [cut, setCut] = useState(false);
  const runs = useChatRuns();
  const openRun = usePanelRun();
  const again = useRunAgain();
  const says = useRunWords();
  const run = runOfResult(entry, runs);
  const failed = run?.outcome === "failed";
  // A stopped run has no result either, and offers the same way on.
  const rerun = failed || run?.outcome === "stopped";
  const status = run && run.outcome !== "unknown" ? says.status(run) : null;
  const late = run ? says.late(run) : null;
  const waiting = waitingOn(run);
  const at = run ? (run.endedAt ?? run.startedAt ?? entry.at) : entry.at;
  const time = at === null ? null : messageClock(at, i18n.language);
  const from =
    run?.startedAt != null && run.endedAt != null && run.endedAt > run.startedAt
      ? run.startedAt
      : null;
  const ran =
    from !== null && at !== null
      ? `${clockRange(from, at, i18n.language)} · ${duration((at - from) / 1000)}`
      : time;
  const color = failed ? undefined : `var(--ng-data-${routineHue(entry.name)})`;
  const line = run ? says.instead(run) : null;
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
        "@container relative card flex flex-col gap-3.5 p-4 transition-[opacity,background-color] duration-100 has-[[data-action=open-run]:hover]:bg-elevated-hover",
        dimmed && "opacity-40",
      )}
    >
      <header className="flex items-center gap-3">
        <span
          aria-hidden
          data-routine-stripe={failed ? "failed" : "ok"}
          style={{ backgroundColor: color }}
          className={cn("my-0.5 w-0.75 flex-none self-stretch rounded-full", failed && "bg-danger")}
        />
        <div className="min-w-0 flex-1">
          <h3 id={titleId} className="line-clamp-2 font-heading text-title break-words">
            {entry.name}
          </h3>
          <p className="text-footnote text-pretty text-ink-2 tabular-nums">
            {status ? (
              <span className={cn("font-medium", failed ? "text-danger" : "text-ink")}>
                {status}
              </span>
            ) : null}
            {status && ran ? " · " : null}
            {ran ?? (status ? null : t("chat.run.kind"))}
            {late ? ` · ${late}` : null}
          </p>
        </div>
        {at !== null ? (
          <RunClock from={from} to={at} color={color} className={cn(failed && "text-danger")} />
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

      {run?.groupMiss ? (
        <p className="text-footnote text-pretty text-ink-2">
          {t(`routines.group.miss.${run.groupMiss}`, { bot: ctx.botName })}
        </p>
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

      {(rerun && run) || ask || open ? (
        <div className="flex flex-wrap gap-2 *:flex-1 @md:*:flex-none">
          {rerun && run ? (
            <Button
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
            <Button
              data-action="open-run"
              aria-describedby={titleId}
              onClick={open}
              className="transform-none! after:absolute after:inset-0 after:rounded-3xl"
            >
              {cut ? t("chat.run.readFull") : t("chat.run.details")}
            </Button>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
