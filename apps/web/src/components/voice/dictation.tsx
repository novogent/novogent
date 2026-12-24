import { callClock } from "@novogent/core";
import { METER_BARS } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { IconButton, iconButtonVariants } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { ArrowUp, Check, Mic, X } from "lucide-react";
import { useEffect, useRef, type KeyboardEvent } from "react";
import { toast } from "sonner";

import { composerTool } from "@/components/chat/composer-parts";

import { useAskingMicrophone } from "./audio";
import { useDictation } from "./use-dictation";

/** The recording panel's round controls, the composer's 40 px tools (44 px under a finger). */
const TOOL_SIZE = "size-10 pointer-coarse:size-11";
/** The meter's newest bars, kept beside the words once they arrive. */
const METER_BARS_BESIDE_WORDS = 6;

/**
 * The composer's lime microphone: speech into the box, to read over before sending, or straight to
 * the Bot as a voice note. While it records, a panel takes over the composer with the level meter,
 * the time, Cancel, Done and Send. With `wordsOnly` nothing is sent from it.
 */
export function DictationButton({
  botId,
  topic,
  audience,
  disabled,
  onText,
  wordsOnly = false,
}: {
  botId: string;
  topic: string | null;
  audience: string | null;
  disabled?: boolean;
  onText: (text: string) => void;
  wordsOnly?: boolean;
}) {
  const { t } = useTranslation();
  const dictation = useDictation({ botId, topic, audience, onText });
  const { problem, clearProblem, retry } = dictation;
  const done = useRef<HTMLButtonElement>(null);
  const asking = useAskingMicrophone(dictation.phase === "starting");

  useEffect(() => {
    if (!problem) return;
    toast.error(t(`voice.problems.${problem}`), {
      id: "dictation",
      // The recording is still here, so nothing has to be said twice.
      action:
        problem === "notHeard" || problem === "noteNotSent"
          ? { label: t("common.retry"), onClick: () => void retry() }
          : undefined,
    });
    clearProblem();
  }, [problem, clearProblem, retry, t]);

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
            dictation.phase === "transcribing" && dictation.words ? (
              <>
                <span role="status" className="sr-only">
                  {t("voice.dictation.working")}
                </span>
                <Heard words={dictation.words} settling />
              </>
            ) : (
              <p role="status" className="text-shimmer min-w-0 flex-1 truncate text-subhead">
                {dictation.phase === "sending"
                  ? t("voice.dictation.sending")
                  : t("voice.dictation.working")}
              </p>
            )
          ) : asking ? (
            <p role="status" className="line-clamp-2 min-w-0 flex-1 text-footnote text-ink-2">
              {t("voice.dictation.allowMic")}
            </p>
          ) : (
            <>
              <span role="status" className="sr-only">
                {dictation.phase === "recording" ? t("voice.dictation.listening") : null}
              </span>
              {dictation.words ? <Heard words={dictation.words} /> : null}
              <Meter
                levels={dictation.levels}
                subscribe={dictation.subscribe}
                bars={dictation.words ? METER_BARS_BESIDE_WORDS : METER_BARS}
              />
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
          {wordsOnly ? null : (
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
          )}
        </div>
      ) : null}
    </>
  );
}

/**
 * The words heard so far on one line, its end always in view. Not announced while they change: the
 * finished text lands in the message box, where it is read.
 */
function Heard({ words, settling = false }: { words: string; settling?: boolean }) {
  return (
    <p
      data-voice="heard"
      className="flex min-w-0 flex-1 justify-end overflow-hidden text-subhead whitespace-nowrap"
    >
      <bdi className={cn("me-auto shrink-0", settling ? "text-shimmer" : "text-ink")}>{words}</bdi>
    </p>
  );
}

/** The live level as bars moving right to left; drawn outside React so it never re-renders the chat. */
function Meter({
  levels,
  subscribe,
  bars: count,
}: {
  levels: { current: number[] };
  subscribe: (listener: () => void) => () => void;
  bars: number;
}) {
  const { t } = useTranslation();
  const bars = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const draw = () => {
      const children = bars.current?.children;
      if (!children) return;
      levels.current.slice(-count).forEach((level, index) => {
        const bar = children[index];
        if (bar instanceof HTMLElement)
          bar.style.transform = `scaleY(${Math.max(0.08, level).toFixed(3)})`;
      });
    };
    draw();
    return subscribe(draw);
  }, [levels, subscribe, count]);
  return (
    <span
      ref={bars}
      role="img"
      aria-label={t("voice.dictation.level")}
      className={cn(
        "flex h-7 min-w-0 items-center justify-end gap-[3px] overflow-hidden",
        count === METER_BARS ? "flex-1" : "shrink-0",
      )}
    >
      {Array.from({ length: count }, (_, index) => (
        <span
          key={index}
          className="h-full w-[3px] shrink-0 origin-center scale-y-[0.08] rounded-full bg-accent"
        />
      ))}
    </span>
  );
}
