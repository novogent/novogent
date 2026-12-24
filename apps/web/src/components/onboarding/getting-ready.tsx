import type { SetupState } from "@novogent/api/schemas/setup";
import { useTranslation } from "@novogent/i18n";
import { DEFAULT_BOT_HUE } from "@novogent/tokens";
import { Button } from "@novogent/ui/components/button";
import type { UseQueryResult } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import { BotFace } from "@/components/bot-face";

import { useWelcomeGo } from "./setup";

/** When the wait gets a word of reassurance; the working face is the only progress shown. */
const SLOW_MS = 20_000;

/**
 * While Novogent's server asks the company Hermes what is still missing: a working face that turns
 * to an error with what happened and what to do when Hermes does not answer. No timer poses as
 * progress; the screen moves on when the answer arrives.
 */
function GettingReady({
  failed,
  retrying,
  onRetry,
  onLater,
}: {
  failed: boolean;
  retrying?: boolean;
  onRetry: () => void;
  onLater: () => void;
}) {
  const { t } = useTranslation();
  const [slow, setSlow] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (failed) return;
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, [failed]);
  useEffect(() => heading.current?.focus({ preventScroll: true }), [failed]);

  return (
    <main className="flex min-h-pane flex-col items-center px-5 pb-[max(env(safe-area-inset-bottom),24px)] text-center md:justify-center">
      <div className="flex w-full flex-1 flex-col items-center justify-center md:flex-none">
        <div className="relative grid size-32 place-items-center">
          <BotFace
            botId="default"
            hue={DEFAULT_BOT_HUE}
            size={104}
            state={failed ? "error" : "working"}
          />
        </div>
        <h1
          ref={heading}
          tabIndex={-1}
          className="mt-10 font-heading text-large text-balance outline-none"
        >
          {failed ? t("onboarding.ready.failedTitle") : t("onboarding.ready.title")}
        </h1>
        <p
          role={failed ? "alert" : "status"}
          className="mt-2 max-w-96 text-body text-balance text-ink-2"
        >
          {failed
            ? t("onboarding.ready.failedBody")
            : slow
              ? t("onboarding.ready.slow")
              : t("onboarding.ready.body")}
        </p>
      </div>
      {failed ? (
        <div className="mx-auto flex w-full max-w-120 flex-col gap-2 pt-8 md:pt-10">
          <Button variant="primary" size="lg" name="retry" onClick={onRetry} busy={retrying}>
            {t("onboarding.ready.retry")}
          </Button>
          <Button variant="quiet" size="lg" name="later" onClick={onLater}>
            {t("onboarding.ready.later")}
          </Button>
        </div>
      ) : null}
    </main>
  );
}

/** A step's wait while the setup state is on its way, or its failure with a retry. */
export function SetupWait({ setup }: { setup: UseQueryResult<SetupState> }) {
  const go = useWelcomeGo();
  return (
    <GettingReady
      failed={setup.isError}
      retrying={setup.isFetching}
      onRetry={() => void setup.refetch()}
      onLater={() => go("home")}
    />
  );
}
