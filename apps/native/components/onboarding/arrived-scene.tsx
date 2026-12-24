import type { Bot } from "@novogent/api/schemas/bots";
import { ARRIVAL_FACES, arrivalLayout } from "@novogent/core";
import { useArrivalWords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { type BotFaceState, hueForBot, seededRandom } from "@novogent/tokens";
import { Button } from "@novogent/ui-native/components/button";
import { Text } from "@novogent/ui-native/components/text";
import { useEffect, useState } from "react";
import { useWindowDimensions, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";

import { BotFace } from "@/components/bot-face";

import { Moment } from "./moment";
import { Bloom, Scene, StepTitle } from "./step";

/** A face's share of the row: shoulder to shoulder, slightly overlapping. */
const SLOT = 0.8;
const FIRST_MS = 150;
const STAGGER_MS = 90;
/** When a landing face reads as landed, though its spring still settles. */
const LANDS_MS = 500;
const DONE_MS = 1200;

/** Where a Bot flies in from: its own point on a loose ring around the row. */
function start(botId: string) {
  const random = seededRandom(botId);
  const angle = random() * Math.PI * 2;
  const radius = 150 + random() * 70;
  return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius * 0.75 };
}

/**
 * "Your Bots are here", for an installation that already has Bots: the main Bot in the middle and
 * up to five others around it, each flying in (the outermost first, the main Bot last) and looking
 * delighted as it lands. A tap settles it; under reduced motion everyone is in place.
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
  const { t } = useTranslation();
  const said = useArrivalWords(bots, chats);
  const reduced = useReducedMotion();
  const { width } = useWindowDimensions();
  const [settled, setSettled] = useState(false);
  const [clock, setClock] = useState(0);
  const still = settled || reduced;

  const count = Math.min(bots.length, ARRIVAL_FACES);
  const more = bots.length - count;
  const size = count === 1 ? 96 : width < 360 ? 50 : width < 420 ? 58 : 64;
  const { slots, landing } = arrivalLayout(count);
  const delayOf = (index: number) => FIRST_MS + Math.max(0, landing.indexOf(index)) * STAGGER_MS;
  const landed = delayOf(0) + LANDS_MS;

  // The choreography runs once, and again only when a tap settles it: `clock` counts the moments
  // at which a face turns glad or rests.
  useEffect(() => {
    const from = Date.now();
    const moments = still
      ? [DONE_MS]
      : Array.from({ length: count }, (_, step) => FIRST_MS + step * STAGGER_MS + LANDS_MS).flatMap(
          (at) => [at, at + DONE_MS],
        );
    setClock(0);
    const timers = moments.map((at) =>
      setTimeout(() => setClock((now) => Math.max(now, Date.now() - from, at)), at),
    );
    return () => timers.forEach(clearTimeout);
  }, [still, count]);

  const faceOf = (index: number): BotFaceState => {
    const since = still ? clock : clock - delayOf(index) - LANDS_MS;
    return since >= 0 && since < DONE_MS ? "done" : "idle";
  };
  const words = still ? 0 : landed;
  const row = bots
    .slice(0, count)
    .map((bot, index) => ({ bot, index, slot: slots[index] ?? 0 }))
    .sort((a, b) => a.slot - b.slot);

  return (
    <Scene
      onTouch={still ? undefined : () => setSettled(true)}
      footer={
        <Moment delay={words + 440} settled={settled}>
          <Button testID="continue" variant="primary" size="lg" onPress={onStart}>
            {said.start}
          </Button>
        </Moment>
      }
    >
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        className="h-32 flex-row items-center justify-center gap-2"
      >
        <View className="flex-row items-center justify-center" style={{ height: size }}>
          {!still && clock >= landed ? (
            <View className="absolute inset-0 items-center justify-center">
              <View style={{ width: size * 1.2, height: size * 1.2 }}>
                <Bloom />
              </View>
            </View>
          ) : null}
          {row.map(({ bot, index, slot }) => {
            const from = start(bot.id);
            return (
              <View
                key={bot.id}
                className="items-center"
                style={{ width: size * SLOT, height: size, zIndex: index === 0 ? 2 : 1 }}
              >
                <Moment
                  kind="gather"
                  delay={delayOf(index)}
                  settled={settled}
                  x={from.x - (slot - (count - 1) / 2) * size * SLOT}
                  y={from.y}
                >
                  <BotFace botId={bot.id} hue={hueForBot(bot)} size={size} state={faceOf(index)} />
                </Moment>
              </View>
            );
          })}
        </View>
        {more > 0 ? (
          <Moment kind="land" delay={words} settled={settled}>
            <View className="rounded-full bg-fill-2 px-2 py-1">
              <Text size="caption" tone="ink-2" strong>
                {t("onboarding.arrived.faces", { count: more })}
              </Text>
            </View>
          </Moment>
        ) : null}
      </View>
      <Moment delay={words + 200} settled={settled} className="mt-10 max-w-88">
        <StepTitle>{said.title}</StepTitle>
      </Moment>
      <Moment delay={words + 260} settled={settled} className="mt-2 max-w-80">
        <Text tone="ink-2" className="text-center">
          {said.body}
        </Text>
      </Moment>
      {said.counts ? (
        <Moment delay={words + 320} settled={settled} className="mt-3">
          <Text size="footnote" tone="ink-2" className="text-center">
            {said.counts}
          </Text>
        </Moment>
      ) : null}
    </Scene>
  );
}
