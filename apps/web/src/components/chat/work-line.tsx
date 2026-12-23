import { stepFamily, type Step, type WorkGroup } from "@novogent/core";
import { Spinner } from "@novogent/ui/components/spinner";
import { cn } from "@novogent/ui/lib/utils";
import { Check, ChevronDown, ShieldAlert, X } from "lucide-react";
import { memo, useId, useState } from "react";

import { BotFace } from "@/components/bot-face";
import { ComputerCard } from "@/components/computer/computer-card";
import { useShell } from "@/components/shell/shell-context";

import { botBubble } from "./bubbles";
import { StepImage } from "./step-image";
import { stepSeconds, useChatWords } from "./words";

/**
 * A run of steps as one line in the Bot's bubble. While the Bot works it is a live line with its
 * latest step, in the present tense while it runs, that rolls on each step; a tap lists the steps
 * before it, listed from the start when the person keeps steps open. Once done it is a quiet
 * past-tense summary after a check that opens the list of steps.
 */
export const WorkLine = memo(function WorkLine({
  group,
  botId,
  hue,
  botName,
}: {
  group: WorkGroup;
  botId: string;
  hue: number;
  botName: string;
}) {
  const { t, duration, step: label } = useChatWords();
  const { stepsOpen } = useShell();
  const [open, setOpen] = useState(false);
  // Null follows the person's setting; a tap on the live line decides for this run.
  const [liveOpen, setLiveOpen] = useState<boolean | null>(null);
  const listId = useId();
  const steps = group.steps;

  if (group.live) {
    const running = steps.findLast((each) => each.status === "running");
    const latest = running ?? steps.at(-1);
    const words = latest
      ? label(latest, running ? "running" : latest.status === "error" ? "failed" : "done")
      : null;
    const more = steps.length > 1;
    const listed = more && (liveOpen ?? stepsOpen.open);
    const line = (
      <>
        <BotFace botId={botId} hue={hue} size={18} state={running ? "working" : "thinking"} />
        <span
          key={latest?.id ?? "thinking"}
          className="chat-roll min-w-0 flex-1 truncate text-footnote"
        >
          {words ? (
            <>
              <span className={running ? "text-shimmer" : "text-ink-2"}>{words.words}</span>
              {words.detail ? <span className="text-ink-2"> · {words.detail}</span> : null}
            </>
          ) : (
            <span className="text-shimmer">{t("chat.work.thinking")}</span>
          )}
        </span>
      </>
    );
    return (
      <div className={cn(botBubble, "flex flex-col gap-1", more && "py-1")}>
        <div aria-live="polite">
          {more ? (
            <button
              type="button"
              aria-expanded={listed}
              aria-controls={listId}
              onClick={() => setLiveOpen(!listed)}
              className="flex min-h-9 w-full items-center gap-2 text-start"
            >
              {line}
              <span className="shrink-0 text-caption text-ink-3 tabular-nums">
                {t("chat.work.steps", { count: steps.length })}
              </span>
              <ChevronDown
                aria-hidden
                className={cn(
                  "size-4 shrink-0 text-ink-3 transition-transform duration-200",
                  listed && "rotate-180",
                )}
              />
              <span className="sr-only">
                {listed ? t("chat.work.hideSteps") : t("chat.work.showSteps")}
              </span>
            </button>
          ) : (
            <div className="flex min-h-8 items-center gap-2">{line}</div>
          )}
        </div>
        {listed ? (
          <StepList group={group} id={listId} botName={botName} compact shown={latest?.id} />
        ) : null}
        {/* The list marks its own steps; the line speaks for the ones it does not show. */}
        {steps.some((each) => each.risky && (!listed || each === latest)) ? (
          <RiskNote botName={botName} />
        ) : null}
        <Images group={group} botId={botId} botName={botName} />
        {/* While the Bot uses its browser or screen, its computer can be watched from here. */}
        {steps.some((each) => ["browser", "computer"].includes(stepFamily(each.tool))) ? (
          <ComputerCard botId={botId} name={botName} />
        ) : null}
      </div>
    );
  }

  const summary = summaryOf(group, { t, duration, label });
  if (!summary) return null;
  const failed = group.steps.some((each) => each.status === "error");
  return (
    <div className={cn(botBubble, "flex flex-col gap-1.5 py-1")}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((value) => !value)}
        className="flex min-h-9 max-w-full items-center gap-2.5 text-start text-footnote"
      >
        <span
          aria-hidden
          className={cn(
            "grid size-4.5 flex-none place-items-center rounded-full text-accent-ink",
            failed ? "bg-warning" : "bg-success",
          )}
        >
          {failed ? (
            <X className="size-3" strokeWidth={3} />
          ) : (
            <Check className="size-3" strokeWidth={3} />
          )}
        </span>
        <span className="min-w-0 flex-1 truncate">{summary}</span>
        <ChevronDown
          aria-hidden
          className={cn(
            "size-4 shrink-0 text-ink-3 transition-transform duration-200",
            open && "rotate-180",
          )}
        />
        <span className="sr-only">
          {open ? t("chat.work.hideSteps") : t("chat.work.showSteps")}
        </span>
      </button>
      {open ? (
        <StepList group={group} id={listId} botName={botName} />
      ) : group.steps.some((each) => each.risky) ? (
        <RiskNote botName={botName} />
      ) : null}
      <Images group={group} botId={botId} botName={botName} />
    </div>
  );
});

/** Says that what a step brought from outside may try to instruct the Bot; nothing to answer. */
function RiskNote({ botName }: { botName: string }) {
  const { t } = useChatWords();
  return (
    <p data-step-risk className="flex items-start gap-2.5 pb-1 text-footnote text-ink-2">
      <span aria-hidden className="mt-0.5 grid size-4.5 shrink-0 place-items-center">
        <ShieldAlert className="size-4 text-warning" />
      </span>
      <span className="min-w-0 flex-1">{t("chat.work.risky", { name: botName })}</span>
    </p>
  );
}

/** The pictures the steps made, each file once: a step that wrote the same file again replaced it. */
function Images({ group, botId, botName }: { group: WorkGroup; botId: string; botName: string }) {
  if (group.images.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {[...new Set(group.images)].map((path) => (
        <StepImage key={path} botId={botId} path={path} botName={botName} />
      ))}
    </div>
  );
}

function groupSeconds(steps: Step[]): number | undefined {
  const starts = steps.map((each) => each.at).filter((at) => at > 0);
  const ends = steps.map((each) => each.endedAt).filter((at): at is number => at !== undefined);
  if (starts.length && ends.length) return (Math.max(...ends) - Math.min(...starts)) / 1000;
  const total = steps.reduce((sum, each) => sum + (each.seconds ?? 0), 0);
  return total > 0 ? total : undefined;
}

function summaryOf(
  group: WorkGroup,
  words: Pick<ReturnType<typeof useChatWords>, "t" | "duration"> & {
    label: ReturnType<typeof useChatWords>["step"];
  },
): string | null {
  const { t, duration, label } = words;
  const steps = group.steps;
  if (steps.length === 0) return group.reasoning ? t("chat.work.thought") : null;
  if (steps.length === 1 && steps[0]) {
    const only = steps[0];
    const { words: text, detail } = label(only, only.status === "error" ? "failed" : "done");
    const seconds = stepSeconds(only);
    return [text, detail, seconds !== undefined && seconds >= 1 ? duration(seconds) : null]
      .filter(Boolean)
      .join(" · ");
  }
  const seconds = groupSeconds(steps);
  const lead =
    seconds !== undefined && seconds >= 1
      ? t("chat.work.workedFor", { duration: duration(seconds) })
      : t("chat.work.worked");
  return `${lead} · ${t("chat.work.steps", { count: steps.length })}`;
}

/**
 * The steps of a run, under its thoughts. `compact` is the live line's list: no thoughts, and
 * without the step the line itself shows (`shown`).
 */
function StepList({
  group,
  id,
  botName,
  compact = false,
  shown,
}: {
  group: WorkGroup;
  id: string;
  botName: string;
  compact?: boolean;
  shown?: string;
}) {
  const { t, duration, step: label } = useChatWords();
  const steps = compact ? group.steps.filter((each) => each.id !== shown) : group.steps;
  return (
    <ol id={id} aria-label={t("chat.work.showSteps")} className="flex flex-col gap-0.5 pb-1">
      {group.reasoning && !compact ? (
        <li className="py-1 text-footnote text-ink-2 italic whitespace-pre-wrap select-text">
          {group.reasoning}
        </li>
      ) : null}
      {steps.map((step) => {
        const phase =
          step.status === "running" ? "running" : step.status === "error" ? "failed" : "done";
        const { words, detail } = label(step, phase);
        const seconds = stepSeconds(step);
        return (
          <li key={step.id} className="flex flex-col py-1">
            <span className="flex items-start gap-2.5 text-footnote">
              <span aria-hidden className="mt-0.5 grid size-4.5 shrink-0 place-items-center">
                {step.status === "running" ? (
                  <Spinner className="size-4 text-accent" />
                ) : step.status === "error" ? (
                  <X className="size-4 text-danger" />
                ) : (
                  <Check className="size-4 text-success" />
                )}
              </span>
              {/* What a step ran, read or met (a command, a file, an error) is copied elsewhere. */}
              <span className="min-w-0 flex-1 select-text">
                <span className={step.status === "error" ? "text-danger" : "text-ink-2"}>
                  {words}
                </span>
                {detail ? <span className="break-all text-ink-2"> · {detail}</span> : null}
                {seconds !== undefined && seconds >= 1 && step.status !== "running" ? (
                  <span className="text-ink-2 tabular-nums"> · {duration(seconds)}</span>
                ) : null}
                {step.status === "error" && step.error ? (
                  <span className="mt-0.5 block text-footnote break-words text-ink-2">
                    {step.error}
                  </span>
                ) : null}
              </span>
            </span>
            {step.asked ? (
              <ul className="mt-1 ms-6.5 flex flex-col gap-0.5 text-footnote text-ink-2 select-text">
                {step.asked.answers.map((answer) => (
                  <li key={answer.question}>
                    {answer.question} ·{" "}
                    <span className="text-ink-2">
                      {answer.answer ??
                        (step.asked?.outcome === "missed"
                          ? t("asks.receipt.missed")
                          : t("asks.receipt.declined"))}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
            {step.risky ? <RiskNote botName={botName} /> : null}
          </li>
        );
      })}
    </ol>
  );
}
