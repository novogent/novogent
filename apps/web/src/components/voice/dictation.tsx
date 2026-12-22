import { callClock } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { IconButton, iconButtonVariants } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { ArrowUp, Check, Mic, X } from "lucide-react";
import { useEffect, useRef, type KeyboardEvent } from "react";
import { toast } from "sonner";

import { composerTool } from "@/components/chat/composer-parts";

import { METER_BARS, useDictation } from "./use-dictation";

/** The recording panel's round controls, the composer's 40 px tools (44 px under a finger). */
const TOOL_SIZE = "size-10 pointer-coarse:size-11";

/**
 * The composer's lime microphone: speech into the box, to read over before sending, or straight to
 * the Bot as a voice note. While it records, a panel takes over the composer with the level meter,
 * the time, Cancel, Done and Send.
 */
export function DictationButton({
  botId,
  topic,
  audience,
  disabled,
  onText,
}: {
  botId: string;
  topic: string | null;
  audience: string | null;
  disabled?: boolean;
  onText: (text: string) => void;
}) {
  const { t } = useTranslation();
  const dictation = useDictation({ botId, topic, audience, onText });
  const { problem, clearProblem } = dictation;
  const done = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!problem) return;
    toast.error(t(`voice.problems.${problem}`), { id: "dictation" });
    clearProblem();
  }, [problem, clearProblem, t]);

  useEffect(() => {
    if (dictation.phase === "recording") done.current?.focus();
  }, [dictation.phase]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    // Esc cancels the recording before it stops a reply.
    event.preventDefault();
    event.stopPropagation();
    dictation.cancel();
  };

  return (
    <>
      <button
        type="button"
        data-voice="dictate"
        disabled={disabled || dictation.active}
        onClick={() => void dictation.start()}
        aria-label={t("voice.dictate")}
        title={t("voice.dictate")}
        className={composerTool("stacked", "lime")}
      >
        <Mic aria-hidden strokeWidth={1.85} />
      </button>
      {dictation.active ? (
        <div
          role="group"
          aria-label={t("voice.dictate")}
          onKeyDown={onKeyDown}
          className="absolute inset-0 z-10 flex animate-fade items-center gap-2 rounded-[inherit] bg-elevated px-2"
        >
          <IconButton
            onClick={dictation.cancel}
            label={t("voice.dictation.cancel")}
            size="md"
            className={TOOL_SIZE}
          >
            <X aria-hidden />
          </IconButton>
          {dictation.phase === "transcribing" || dictation.phase === "sending" ? (
            <p role="status" className="text-shimmer min-w-0 flex-1 truncate text-subhead">
              {dictation.phase === "sending"
                ? t("voice.dictation.sending")
                : t("voice.dictation.working")}
            </p>
          ) : (
            <>
              <span role="status" className="sr-only">
                {t("voice.dictation.listening")}
              </span>
              <Meter levels={dictation.levels} subscribe={dictation.subscribe} />
              <span className="shrink-0 text-footnote text-ink-2 tabular-nums">
                {callClock(dictation.elapsed)}
              </span>
            </>
          )}
          <button
            ref={done}
            type="button"
            data-voice="dictate-done"
            disabled={dictation.phase !== "recording"}
            onClick={() => void dictation.stop()}
            aria-label={t("voice.dictation.done")}
            title={t("voice.dictation.done")}
            className={cn(iconButtonVariants({ variant: "filled", size: "md" }), TOOL_SIZE)}
          >
            <Check aria-hidden strokeWidth={2.25} />
          </button>
          <button
            type="button"
            data-voice="send-note"
            disabled={dictation.phase !== "recording"}
            onClick={() => void dictation.stop("note")}
            aria-label={t("voice.dictation.sendNote")}
            title={t("voice.dictation.sendNote")}
            className={composerTool("pill", "ink")}
          >
            <ArrowUp aria-hidden strokeWidth={2.25} />
          </button>
        </div>
      ) : null}
    </>
  );
}

/** The live level as bars moving right to left; drawn outside React so it never re-renders the chat. */
function Meter({
  levels,
  subscribe,
}: {
  levels: { current: number[] };
  subscribe: (listener: () => void) => () => void;
}) {
  const { t } = useTranslation();
  const bars = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const draw = () => {
      const children = bars.current?.children;
      if (!children) return;
      levels.current.forEach((level, index) => {
        const bar = children[index];
        if (bar instanceof HTMLElement)
          bar.style.transform = `scaleY(${Math.max(0.08, level).toFixed(3)})`;
      });
    };
    draw();
    return subscribe(draw);
  }, [levels, subscribe]);
  return (
    <span
      ref={bars}
      role="img"
      aria-label={t("voice.dictation.level")}
      className="flex h-7 min-w-0 flex-1 items-center justify-end gap-[3px] overflow-hidden"
    >
      {Array.from({ length: METER_BARS }, (_, index) => (
        <span
          key={index}
          className="h-full w-[3px] shrink-0 origin-center scale-y-[0.08] rounded-full bg-accent"
        />
      ))}
    </span>
  );
}
