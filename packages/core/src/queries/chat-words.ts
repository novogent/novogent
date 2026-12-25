import type { Loop } from "@novogent/api/schemas/chat";
import { useTranslation } from "@novogent/i18n";
import { useCallback } from "react";

import { readableLine } from "../chat/markdown.ts";
import {
  chatMarkdown,
  durationParts,
  messageClock,
  onPersonsComputer,
  stepLabel,
  timeHeader,
  type Helper,
  type Step,
  type StepPhase,
  type TimelineEntry,
  type WorkGroup,
} from "../index.ts";

/** How a chat says durations and steps in the current language. */
export function useChatWords() {
  const { t, i18n } = useTranslation();
  const clock = useCallback((at: number) => messageClock(at, i18n.language), [i18n.language]);
  const duration = useCallback(
    (seconds: number) =>
      durationParts(seconds)
        .map(({ unit, value }) => t(`chat.duration.${unit}`, { count: value }))
        .join(" "),
    [t],
  );
  const step = useCallback(
    (each: Pick<Step, "tool" | "args" | "context" | "label">, phase: StepPhase) => {
      const { key, detail } = stepLabel(each, phase);
      const parts = onPersonsComputer(each) ? [t("chat.work.yourComputer"), detail] : [detail];
      return { words: t(key), detail: parts.filter(Boolean).join(" · ") };
    },
    [t],
  );
  return { t, duration, step, clock };
}

type ChatWords = ReturnType<typeof useChatWords>;

/** Seconds a step took: Hermes's own count, else from when it started to when it ended. */
export function stepSeconds(step: Step): number | undefined {
  if (step.seconds !== undefined) return step.seconds;
  if (step.endedAt !== undefined && step.at) return (step.endedAt - step.at) / 1000;
  return undefined;
}

function groupSeconds(steps: Step[]): number | undefined {
  const starts = steps.map((each) => each.at).filter((at) => at > 0);
  const ends = steps.map((each) => each.endedAt).filter((at): at is number => at !== undefined);
  if (starts.length && ends.length) return (Math.max(...ends) - Math.min(...starts)) / 1000;
  const total = steps.reduce((sum, each) => sum + (each.seconds ?? 0), 0);
  return total > 0 ? total : undefined;
}

/** A finished run of steps in one line: its one step, or how long it took and how many there were. */
export function workSummary(
  group: WorkGroup,
  { t, duration, step: label }: ChatWords,
): string | null {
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

/** What a helper does now, or what it came back with. */
export function helperDoing(helper: Helper, { t, step, clock }: ChatWords): string {
  if (helper.resumes === null) return t("chat.helpers.resumesSoon");
  if (helper.resumes !== undefined)
    return t("chat.helpers.resumes", { time: clock(helper.resumes) });
  if (helper.status === "queued") return t("chat.helpers.queued");
  if (helper.status === "running") {
    if (!helper.tool) return t("chat.helpers.thinking");
    const { words, detail } = step({ tool: helper.tool }, "running");
    return [words, helper.detail ?? detail].filter(Boolean).join(" · ");
  }
  // The answer is Markdown, whose one line here is its words, or data (JSON), which has none.
  const data = /^\s*(?:```(?:json)?\s*)?[{[]\s*["{[]/.test(helper.summary ?? "");
  const said = helper.summary && !data ? readableLine(helper.summary) : "";
  if (helper.status === "done") return said || t("chat.helpers.done");
  if (helper.status === "stopped") return t("chat.helpers.stopped");
  return [t("chat.helpers.failed"), said].filter(Boolean).join(" · ");
}

/** What a helper does now, or how it ended and how long it took. */
export function helperActivity(helper: Helper, words: ChatWords): string {
  const end = helperDoing(helper, words);
  if (helper.status === "queued" || helper.status === "running") return end;
  return helper.seconds !== undefined && helper.seconds >= 1
    ? `${end} · ${words.duration(helper.seconds)}`
    : end;
}

/** What a chat's loop says of itself: its chip, and its title over what it repeats. */
export function useLoopWords(loop: Loop): { label: string; title: string } {
  const { t } = useTranslation();
  const every = (seconds: number) =>
    seconds % 86_400 === 0
      ? t("chat.every.days", { count: seconds / 86_400 })
      : seconds % 3_600 === 0
        ? t("chat.every.hours", { count: seconds / 3_600 })
        : t("chat.every.minutes", { count: Math.max(1, Math.round(seconds / 60)) });
  const own = loop.intervalSeconds === null;
  const pace = { every: every(loop.intervalSeconds ?? 0) };
  return {
    label:
      loop.status === "done"
        ? t("chat.loop.done")
        : loop.status === "paused"
          ? t("chat.loop.paused")
          : own
            ? t("chat.loop.ownPace")
            : t("chat.loop.chip", pace),
    title: own ? t("chat.loop.titleOwnPace") : t("chat.loop.title", pace),
  };
}

/** The day and the clock a chat's time header shows. */
export function useTimeHeader(): (at: number, now: number) => { day: string; time: string } {
  const { t, i18n } = useTranslation();
  return useCallback(
    (at, now) =>
      timeHeader(at, now, i18n.language, {
        today: t("chat.today"),
        yesterday: t("chat.yesterday"),
      }),
    [t, i18n.language],
  );
}

/** Writes the conversation as Markdown, to copy or to share, under its title. */
export function useTranscript(
  name: string,
  entries: TimelineEntry[],
): () => { title: string; text: string } {
  const { t } = useTranslation();
  const header = useTimeHeader();
  return useCallback(() => {
    const title = t("chat.menu.title", { name });
    const text = chatMarkdown(entries, {
      title,
      you: t("chat.you"),
      bot: name,
      when: (at) => {
        const { day, time } = header(at, Date.now());
        return `${day} ${time}`;
      },
      attachment: (file) => t("chat.menu.attached", { name: file }),
    });
    return { title, text };
  }, [entries, name, header, t]);
}

/** Why the last message did not go, in the person's words; null for a stop the chat shows itself. */
export function useSendProblem(
  error: string | null,
  name: string,
): { text: string; detail?: string } | null {
  const { t } = useTranslation();
  if (!error || error === "paused" || error.startsWith("budget_")) return null;
  switch (error) {
    case "send_failed":
      return { text: t("chat.sendFailed") };
    case "not_taken":
      return { text: t("chat.notTaken", { name }) };
    case "audience_changed":
      return { text: t("groups.people.changed") };
    case "not_kept_apart":
      return { text: t("chat.notKeptApart", { name }) };
    case "other_computer":
      return { text: t("chat.otherComputer", { name }) };
    default:
      return { text: t("chat.failed", { name }), detail: error };
  }
}
