import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { useEffect, useState, type CSSProperties } from "react";

import { BotFace } from "@/components/bot-face";
import { useMedia } from "@/components/bot-editor/hooks";
import { NovogentMark } from "@/components/novogent-mark";

/**
 * A company of Bots gathering around the Novogent mark: each face comes in from its own point
 * further out and settles in a loose ring, then the words rise. Positions are px from the centre
 * of an 18 rem stage, so the ring fits a 375 px phone.
 */
const GATHERING = [
  { id: "welcome-a", x: -118, y: -44, size: 44, hue: 190 },
  { id: "welcome-b", x: -64, y: -114, size: 32, hue: 40 },
  { id: "welcome-c", x: 34, y: -120, size: 40, hue: 140 },
  { id: "welcome-d", x: 112, y: -60, size: 36, hue: 345 },
  { id: "welcome-e", x: 122, y: 42, size: 44, hue: 65 },
  { id: "welcome-f", x: 60, y: 114, size: 32, hue: 300 },
  { id: "welcome-g", x: -48, y: 118, size: 40, hue: 15 },
  { id: "welcome-h", x: -124, y: 62, size: 32, hue: 240 },
] as const;

/** How much further out each face starts, as a share of its resting offset. */
const FROM = 0.9;
const STAGGER_MS = 70;
/** When the words start to rise, and when the choreography has landed. */
const WORDS_MS = 1100;
const LANDED_MS = 1900;

const delay = (ms: number) => ({ "--delay": `${ms}ms` }) as CSSProperties;

/**
 * The first screen of a new installation: the mark, the gathering, "Meet Novogent" and Get started.
 * A tap anywhere settles the moment at once; under reduced motion everything is in place.
 */
export function WelcomeScene({ onStart }: { onStart: () => void }) {
  const { t } = useTranslation();
  const reduced = useMedia("(prefers-reduced-motion: reduce)");
  const [settled, setSettled] = useState(false);
  const [landed, setLanded] = useState(false);
  const ready = landed || settled || reduced;

  useEffect(() => {
    if (ready) return;
    const timer = setTimeout(() => setLanded(true), LANDED_MS);
    return () => clearTimeout(timer);
  }, [ready]);

  return (
    <main
      data-settled={settled || undefined}
      onPointerDown={ready ? undefined : () => setSettled(true)}
      className="relative flex min-h-pane flex-col items-center overflow-hidden px-5 pb-[max(env(safe-area-inset-bottom),24px)] text-center md:justify-center"
    >
      <div className="flex w-full flex-1 flex-col items-center justify-center pt-10 md:flex-none md:pt-0">
        <div aria-hidden className="relative grid size-72 place-items-center">
          {GATHERING.map((face, index) => (
            <span
              key={face.id}
              className="absolute top-1/2 left-1/2"
              style={{ transform: `translate(calc(${face.x}px - 50%), calc(${face.y}px - 50%))` }}
            >
              <span
                className="ng-onboarding-gather block"
                style={
                  {
                    "--from-x": `${face.x * FROM}px`,
                    "--from-y": `${face.y * FROM}px`,
                    "--delay": `${index * STAGGER_MS}ms`,
                  } as CSSProperties
                }
              >
                <BotFace botId={face.id} hue={face.hue} size={face.size} />
              </span>
            </span>
          ))}
          <span
            className="ng-onboarding-land relative grid size-22 place-items-center rounded-3xl bg-elevated shadow-float"
            style={delay(500)}
          >
            <NovogentMark className="size-14 text-ink" />
          </span>
        </div>

        <h1 className="ng-onboarding-rise mt-6 text-large" style={delay(WORDS_MS)}>
          {t("onboarding.welcome.title")}
        </h1>
        <p
          className="ng-onboarding-rise mt-2 max-w-72 text-body text-balance text-ink-2 md:max-w-96"
          style={delay(WORDS_MS + 90)}
        >
          {t("onboarding.welcome.body")}
        </p>
      </div>

      <div
        className="ng-onboarding-rise mx-auto w-full max-w-120 pt-8 md:pt-10"
        style={delay(WORDS_MS + 240)}
        inert={!ready}
      >
        <Button variant="primary" size="lg" name="start" onClick={onStart}>
          {t("onboarding.welcome.start")}
        </Button>
      </div>
    </main>
  );
}
