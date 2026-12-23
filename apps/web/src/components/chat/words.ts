import {
  durationParts,
  onPersonsComputer,
  stepLabel,
  type Step,
  type StepPhase,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useCallback } from "react";

/** How a chat says durations and steps in the current language. */
export function useChatWords() {
  const { t } = useTranslation();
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
  return { t, duration, step };
}

/** Seconds a step took: Hermes's own count, else from when it started to when it ended. */
export function stepSeconds(step: Step): number | undefined {
  if (step.seconds !== undefined) return step.seconds;
  if (step.endedAt !== undefined && step.at) return (step.endedAt - step.at) / 1000;
  return undefined;
}
