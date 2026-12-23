import type { BotAvatar, BotMakeStep } from "@novogent/api/schemas/bots";
import { useTranslation } from "@novogent/i18n";
import { useEffect, useRef, useState, type CSSProperties } from "react";

import { BotFace } from "@/components/bot-face";
import { stepRows, type Making } from "@/components/making";
import { Bloom } from "@/components/onboarding/step";
import { StepList } from "@/components/step-list";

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

/**
 * The new Bot while Hermes sets it up: its face at work, what it takes as a list that fills in as
 * the server reports each step, and, past 20 s, that the wait is normal. Once made, the face is
 * glad over a bloom. The heading takes focus, so a screen reader starts with it; the running step
 * is read out as it changes.
 */
export function MakingBot({ making }: { making: Making<MakingFace, BotMakeStep> }) {
  const { t } = useTranslation();
  const { subject } = making;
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
          botId={subject.botId}
          hue={subject.hue}
          size={96}
          state={making.made ? "done" : "working"}
          {...(subject.look ? { look: subject.look } : {})}
          image={subject.image}
        />
      </div>
      <h2
        id="making-bot-title"
        ref={heading}
        tabIndex={-1}
        className="mt-6 max-w-96 animate-rise text-large text-balance outline-none"
      >
        {making.made
          ? t("botEditor.making.ready", { name: subject.name })
          : t("botEditor.making.title", { name: subject.name })}
      </h2>
      <p className="mt-2 max-w-96 animate-rise text-body text-balance text-ink-2" style={rise(50)}>
        {t("botEditor.making.body", { name: subject.name })}
      </p>
      {making.steps.length ? (
        <div className="mt-6 w-full max-w-96 animate-rise card px-4 py-1" style={rise(100)}>
          <StepList steps={stepRows(making, (step) => t(`botEditor.making.steps.${step}`))} />
        </div>
      ) : null}
      <p role="status" className="sr-only">
        {making.made
          ? t("botEditor.making.ready", { name: subject.name })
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
