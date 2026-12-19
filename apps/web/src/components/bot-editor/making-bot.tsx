import type { BotAvatar, BotMakeEvent, BotMakeStep, BotSaved } from "@novogent/api/schemas/bots";
import { useTranslation } from "@novogent/i18n";
import { Spinner } from "@novogent/ui/components/spinner";
import { cn } from "@novogent/ui/lib/utils";
import { Check, Circle } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";

import { BotFace } from "@/components/bot-face";
import { Bloom } from "@/components/onboarding/step";

/** When the screen adds that the wait is normal; Hermes takes up to a minute for a new Bot. */
const SLOW_MS = 20_000;

/** The Bot being made, as the screen draws it before Hermes has it. */
export interface MakingFace {
  name: string;
  botId: string;
  hue: number;
  look: BotAvatar | null;
  image: string | null;
}

/** How far making a Bot has come, from the server's steps. */
export interface Making extends MakingFace {
  steps: readonly BotMakeStep[];
  /** The step running now; null before the first and once the Bot is made. */
  step: BotMakeStep | null;
  made: boolean;
}

/**
 * Follows one Bot being made: `make` reads the steps the server streams and resolves with the Bot
 * once it is made, or null when the page left first (the server makes it to the end anyway). A
 * failure clears the screen and throws the server's error.
 */
export function useBotMaking() {
  const [making, setMaking] = useState<Making | null>(null);
  const running = useRef<AbortController | null>(null);
  useEffect(() => () => running.current?.abort(), []);

  const make = useCallback(
    async (
      face: MakingFace,
      start: (signal: AbortSignal) => Promise<AsyncIterable<BotMakeEvent>>,
    ): Promise<BotSaved | null> => {
      if (running.current) return null;
      const controller = new AbortController();
      running.current = controller;
      setMaking({ ...face, steps: [], step: null, made: false });
      try {
        for await (const event of await start(controller.signal)) {
          if (event.type === "steps") setMaking((now) => now && { ...now, steps: event.steps });
          else if (event.type === "step") setMaking((now) => now && { ...now, step: event.step });
          else {
            setMaking((now) => now && { ...now, step: null, made: true });
            return event.saved;
          }
        }
        throw new Error("The server stopped before the Bot was made.");
      } catch (error) {
        if (controller.signal.aborted) return null;
        setMaking(null);
        throw error;
      } finally {
        running.current = null;
      }
    },
    [],
  );

  return { making, make };
}

type StepState = "done" | "now" | "next";

function stepState(making: Making, index: number): StepState {
  if (making.made) return "done";
  const at = making.step === null ? -1 : making.steps.indexOf(making.step);
  return index < at ? "done" : index === at ? "now" : "next";
}

/**
 * The new Bot while Hermes sets it up: its face at work, what it takes as a list that fills in as
 * the server reports each step, and, past 20 s, that the wait is normal. Once made, the face is
 * glad over a bloom. The heading takes focus, so a screen reader starts with it; the running step
 * is read out as it changes.
 */
export function MakingBot({ making }: { making: Making }) {
  const { t } = useTranslation();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, []);
  const rise = (ms: number) => ({ animationDelay: `${ms}ms` }) as CSSProperties;

  return (
    <section
      data-making={making.made ? "made" : (making.step ?? "starting")}
      aria-labelledby="making-bot-title"
      className="flex flex-col items-center pt-8 pb-6 text-center"
    >
      <div className="relative grid size-32 place-items-center">
        {making.made ? <Bloom /> : null}
        <BotFace
          botId={making.botId}
          hue={making.hue}
          size={96}
          state={making.made ? "done" : "working"}
          {...(making.look ? { look: making.look } : {})}
          image={making.image}
        />
      </div>
      <h2
        id="making-bot-title"
        ref={heading}
        tabIndex={-1}
        className="mt-6 max-w-96 animate-rise text-large text-balance outline-none"
      >
        {making.made
          ? t("botEditor.making.ready", { name: making.name })
          : t("botEditor.making.title", { name: making.name })}
      </h2>
      <p className="mt-2 max-w-96 animate-rise text-body text-balance text-ink-2" style={rise(50)}>
        {t("botEditor.making.body", { name: making.name })}
      </p>
      {making.steps.length ? (
        <ol
          className="mt-6 w-full max-w-96 animate-rise card px-4 py-1 text-left"
          style={rise(100)}
        >
          {making.steps.map((step, index) => {
            const state = stepState(making, index);
            return (
              <li
                key={step}
                data-step={step}
                data-state={state}
                aria-current={state === "now" ? "step" : undefined}
                className="flex min-h-11 items-center gap-3 py-2.5 not-first:separator-t"
              >
                <span aria-hidden className="grid size-5 shrink-0 place-items-center">
                  {state === "done" ? (
                    <Check className="size-4.5 text-success" strokeWidth={2.5} />
                  ) : state === "now" ? (
                    <Spinner className="text-ink" />
                  ) : (
                    <Circle className="size-3.5 text-ink-3" strokeWidth={2.25} />
                  )}
                </span>
                <span
                  className={cn(
                    "min-w-0 text-subhead",
                    state === "now" ? "text-shimmer font-medium" : null,
                    state === "next" ? "text-ink-2" : null,
                  )}
                >
                  {t(`botEditor.making.steps.${step}`)}
                </span>
              </li>
            );
          })}
        </ol>
      ) : null}
      <p role="status" className="sr-only">
        {making.made
          ? t("botEditor.making.ready", { name: making.name })
          : making.step
            ? t("botEditor.making.now", { step: t(`botEditor.making.steps.${making.step}`) })
            : null}
      </p>
      {slow && !making.made ? (
        <p className="mt-4 max-w-96 animate-rise text-footnote text-balance text-ink-2">
          {t("botEditor.making.slow")}
        </p>
      ) : null}
    </section>
  );
}
