import type { Bot } from "@novogent/api/schemas/bots";
import { ARRIVAL_FACES, arrivalLayout, cappedCount, namesLine } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { hueForBot, seededRandom, type BotFaceState } from "@novogent/tokens";
import { Button } from "@novogent/ui/components/button";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";

import { BotFace } from "@/components/bot-face";
import { useMedia } from "@/components/bot-editor/hooks";

import { Bloom } from "./step";

/** A face's share of the row: shoulder to shoulder, slightly overlapping. */
const SLOT = 0.8;
const FIRST_MS = 150;
const STAGGER_MS = 90;
/** When a landing face reads as landed, though its spring still settles. */
const LANDS_MS = 500;
const DONE_MS = 1200;

const delay = (ms: number) => ({ "--delay": `${ms}ms` }) as CSSProperties;

/**
 * "Your Bots are here", for an installation that already has Bots: the main Bot in the middle and
 * up to five others around it, each flying in from its own point on a loose ring (the outermost
 * first, the main Bot last) and looking delighted as it lands. A tap settles it at once; under
 * reduced motion everyone is in place.
 */
export function ArrivedScene({
  bots,
  chats,
  onStart,
}: {
  /** In welcome order, the main Bot first. */
  bots: readonly Bot[];
  /** Conversations people have had with them; null when Hermes could not count them. */
  chats: number | null;
  onStart: () => void;
}) {
  const { t, i18n } = useTranslation();
  const reduced = useMedia("(prefers-reduced-motion: reduce)");
  const narrow = useMedia("(max-width: 359px)");
  const phone = useMedia("(max-width: 419px)");
  const shown = bots.slice(0, ARRIVAL_FACES);
  const more = bots.length - shown.length;
  const size = shown.length === 1 ? 96 : narrow ? 50 : phone ? 58 : 64;
  const { slots, landing } = useMemo(() => arrivalLayout(shown.length), [shown.length]);
  const delayOf = (index: number) => FIRST_MS + Math.max(0, landing.indexOf(index)) * STAGGER_MS;
  const landed = delayOf(0) + LANDS_MS;

  const [settled, setSettled] = useState(false);
  const still = settled || reduced;
  const [faces, setFaces] = useState<BotFaceState[]>(() => shown.map(() => "idle"));
  const [arrived, setArrived] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    const at = (ms: number, run: () => void) => timers.push(setTimeout(run, ms));
    const set = (index: number, state: BotFaceState) =>
      setFaces((all) => all.map((face, i) => (i === index ? state : face)));
    if (still) {
      setFaces(shown.map(() => "done"));
      setArrived(true);
      at(DONE_MS, () => setFaces(shown.map(() => "idle")));
    } else {
      shown.forEach((_, index) => {
        at(delayOf(index) + LANDS_MS, () => set(index, "done"));
        at(delayOf(index) + LANDS_MS + DONE_MS, () => set(index, "idle"));
      });
      at(landed, () => setArrived(true));
    }
    return () => timers.forEach(clearTimeout);
    // The choreography starts once, and again only when a tap settles it.
  }, [still]);

  const n = shown.length;
  const start = (bot: Bot, index: number) => {
    const random = seededRandom(bot.id);
    const angle = random() * Math.PI * 2;
    const radius = 150 + random() * 70;
    const slotX = ((slots[index] ?? 0) - (n - 1) / 2) * size * SLOT;
    return { x: Math.cos(angle) * radius - slotX, y: Math.sin(angle) * radius * 0.75 };
  };

  const line = namesLine(
    bots.map((bot) => bot.name),
    bots.length,
  );
  const who = new Intl.ListFormat(i18n.language, { type: "conjunction" }).format([
    ...line.names,
    ...(line.more > 0 ? [t("onboarding.arrived.more", { count: line.more })] : []),
  ]);
  const body =
    chats !== null && chats > 0
      ? t("onboarding.arrived.withChats", { who })
      : t("onboarding.arrived.ready", { who, count: bots.length });
  const chatCount = chats === null ? null : cappedCount(chats);
  const words = still ? 0 : landed;

  return (
    <main
      data-settled={settled || undefined}
      onPointerDown={still ? undefined : () => setSettled(true)}
      className="relative flex min-h-pane flex-col items-center overflow-hidden px-5 pb-[max(env(safe-area-inset-bottom),24px)] text-center md:justify-center"
    >
      <div className="flex w-full flex-1 flex-col items-center justify-center md:flex-none">
        <div aria-hidden className="relative grid h-32 w-full place-items-center">
          <span className="relative flex items-end gap-2">
            <span className="relative flex" style={{ height: size }}>
              {arrived && !still ? (
                <span
                  className="absolute top-1/2 left-1/2 -translate-1/2"
                  style={{ width: size * 1.2, height: size * 1.2 }}
                >
                  <Bloom />
                </span>
              ) : null}
              {shown
                .map((bot, index) => ({ bot, index, slot: slots[index] ?? 0 }))
                .sort((a, b) => a.slot - b.slot)
                .map(({ bot, index }) => {
                  const from = start(bot, index);
                  return (
                    <span
                      key={bot.id}
                      className="relative"
                      style={{ width: size * SLOT, height: size, zIndex: index === 0 ? 2 : 1 }}
                    >
                      <span className="absolute bottom-0 left-1/2 -translate-x-1/2">
                        <span
                          className="ng-onboarding-gather block"
                          style={
                            {
                              "--from-x": `${from.x}px`,
                              "--from-y": `${from.y}px`,
                              "--delay": `${delayOf(index)}ms`,
                            } as CSSProperties
                          }
                        >
                          <BotFace
                            botId={bot.id}
                            hue={hueForBot(bot)}
                            size={size}
                            state={faces[index] ?? "idle"}
                          />
                        </span>
                      </span>
                    </span>
                  );
                })}
            </span>
            {more > 0 ? (
              <span
                className="ng-onboarding-land mb-2 inline-flex h-6 items-center rounded-full bg-fill-2 px-2 text-caption font-semibold text-ink-2 tabular-nums"
                style={delay(words)}
              >
                {t("onboarding.arrived.faces", { count: more })}
              </span>
            ) : null}
          </span>
        </div>
        <h1
          ref={heading}
          tabIndex={-1}
          className="ng-onboarding-rise mt-10 w-full max-w-88 text-large text-balance outline-none"
          style={delay(words + 200)}
        >
          {t("onboarding.arrived.title", { count: bots.length })}
        </h1>
        <p
          className="ng-onboarding-rise mt-2 max-w-80 text-body text-balance text-ink-2"
          style={delay(words + 260)}
        >
          {body}
        </p>
        {chatCount ? (
          <p
            className="ng-onboarding-rise mt-3 text-footnote text-ink-2 tabular-nums"
            style={delay(words + 320)}
          >
            {t("onboarding.arrived.counts", {
              bots: t("onboarding.arrived.bots", { count: bots.length }),
              chats: chatCount.capped
                ? t("onboarding.arrived.chatsCapped")
                : t("onboarding.arrived.chats", { count: chatCount.count }),
            })}
          </p>
        ) : null}
      </div>
      <div
        className="ng-onboarding-rise mx-auto w-full max-w-120 pt-8 md:pt-10"
        style={delay(words + 440)}
      >
        <Button variant="primary" size="lg" name="continue" onClick={onStart}>
          {bots.length === 1
            ? t("onboarding.arrived.openChat")
            : t("onboarding.arrived.openRoster")}
        </Button>
      </div>
    </main>
  );
}
