import type { SetupState } from "@novogent/api/schemas/setup";
import { isFresh } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button } from "@novogent/ui/components/button";
import { Circle } from "lucide-react";
import { useEffect, useRef } from "react";

import { BotFace } from "@/components/bot-face";

/**
 * For someone other than the owner while the installation is still being set up: what is still
 * to come, in the person's words, and no step they cannot act on. The page reads the setup again
 * on its own and moves on when the owner is done.
 */
export function WaitingNote({
  state,
  onLookAround,
}: {
  state: SetupState;
  onLookAround: () => void;
}) {
  const { t } = useTranslation();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  const todo = [
    { key: "model", done: state.model !== "missing", text: t("onboarding.waiting.model") },
    { key: "bot", done: !isFresh(state), text: t("onboarding.waiting.bot") },
  ].filter((item) => !item.done);

  return (
    <main className="flex min-h-pane flex-col items-center px-5 pb-[max(env(safe-area-inset-bottom),24px)] text-center md:justify-center">
      <div className="flex w-full flex-1 flex-col items-center justify-center md:flex-none">
        <div className="relative grid size-32 place-items-center">
          <BotFace botId={state.main.id} hue={hueForBot(state.main)} size={96} />
        </div>
        <h1
          ref={heading}
          tabIndex={-1}
          className="ng-onboarding-rise mt-10 max-w-96 text-large text-balance outline-none"
        >
          {t("onboarding.waiting.title")}
        </h1>
        <p
          role="status"
          className="ng-onboarding-rise mt-2 max-w-96 text-body text-balance text-ink-2"
        >
          {t("onboarding.waiting.body")}
        </p>
        {todo.length ? (
          <ul className="ng-onboarding-rise mt-6 w-full max-w-96 space-y-2 card px-4 py-3 text-start">
            {todo.map((item) => (
              <li key={item.key} className="flex items-start gap-2.5 text-subhead">
                <Circle
                  className="mt-1 size-3.5 shrink-0 text-ink-2"
                  strokeWidth={2.25}
                  aria-hidden
                />
                {item.text}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <div className="mx-auto w-full max-w-120 pt-8 md:pt-10">
        <Button size="lg" name="look-around" onClick={onLookAround}>
          {t("onboarding.waiting.lookAround")}
        </Button>
      </div>
    </main>
  );
}
