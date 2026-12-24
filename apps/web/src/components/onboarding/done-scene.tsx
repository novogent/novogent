import type { Bot } from "@novogent/api/schemas/bots";
import { useTranslation } from "@novogent/i18n";
import { hueForBot, type BotFaceState } from "@novogent/tokens";
import { Button } from "@novogent/ui/components/button";
import { useEffect, useRef, useState, type CSSProperties } from "react";

import { BotFace } from "@/components/bot-face";
import { PairPhoneSection } from "@/components/security/pair-phone";
import { useDevices } from "@/components/security/queries";

import { Bloom } from "./step";

/** How long the new face looks delighted before it rests. */
const DONE_MS = 1600;

const delay = (ms: number) => ({ "--delay": `${ms}ms` }) as CSSProperties;

/**
 * The welcome's last beat: the first Bot lands with a small bounce over a bloom, says it is ready,
 * and its chat is one tap away. On a computer it also offers the code that signs a phone in.
 */
export function DoneScene({
  bot,
  needsModel,
  onStart,
}: {
  bot: Bot;
  needsModel: boolean;
  onStart: () => void;
}) {
  const { t } = useTranslation();
  const hue = hueForBot(bot);
  const devices = useDevices();
  const [state, setState] = useState<BotFaceState>("done");
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    const timer = setTimeout(() => setState("idle"), DONE_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <main className="relative flex min-h-pane flex-col items-center overflow-hidden px-5 pb-[max(env(safe-area-inset-bottom),24px)] text-center md:justify-center">
      <div className="flex w-full flex-1 flex-col items-center justify-center md:flex-none">
        <div className="relative grid size-32 place-items-center">
          <span className="relative block size-28">
            <Bloom delay={350} />
            <span className="ng-onboarding-land relative block">
              <BotFace botId={bot.id} hue={hue} size={112} state={state} />
            </span>
          </span>
        </div>
        <h1
          ref={heading}
          tabIndex={-1}
          className="ng-onboarding-rise mt-10 w-full max-w-88 font-heading text-large text-balance break-words outline-none"
          style={delay(260)}
        >
          {t(needsModel ? "onboarding.done.meet" : "onboarding.done.title", { name: bot.name })}
        </h1>
        <p
          className="ng-onboarding-rise mt-2 max-w-72 text-body text-balance text-ink-2"
          style={delay(330)}
        >
          {t(needsModel ? "onboarding.done.needsModel" : "onboarding.done.body")}
        </p>
      </div>
      <div className="ng-onboarding-rise mx-auto w-full max-w-120 pt-8 md:pt-10" style={delay(480)}>
        <Button variant="primary" size="lg" name="start-chat" onClick={onStart}>
          {t("onboarding.done.start")}
        </Button>
      </div>
      {devices.data ? (
        <div
          className="ng-onboarding-rise mx-auto hidden w-full max-w-120 pt-8 text-start md:block"
          style={delay(560)}
        >
          <PairPhoneSection devices={devices.data} />
        </div>
      ) : null}
    </main>
  );
}
