import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Text } from "@novogent/ui-native/components/text";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";

import { BotFace } from "@/components/bot-face";
import { Mark } from "@/components/mark";

import { Moment } from "./moment";
import { Scene, StepTitle } from "./step";

/** Half of the square stage the faces stand on; their places are points from its centre. */
const HALF = 144;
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

/**
 * The first screen of a new installation: Bots gathering around the mark, "Meet Novogent" and Get
 * started. A tap anywhere settles the moment; under reduced motion everything is in place.
 */
export function WelcomeScene({ onStart }: { onStart: () => void }) {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const [settled, setSettled] = useState(false);
  const [landed, setLanded] = useState(false);
  const ready = landed || settled || reduced;

  useEffect(() => {
    if (ready) return;
    const timer = setTimeout(() => setLanded(true), LANDED_MS);
    return () => clearTimeout(timer);
  }, [ready]);

  return (
    <Scene
      onTouch={ready ? undefined : () => setSettled(true)}
      footer={
        <Moment delay={WORDS_MS + 240} settled={settled}>
          <Button testID="start" variant="primary" size="lg" disabled={!ready} onPress={onStart}>
            {t("onboarding.welcome.start")}
          </Button>
        </Moment>
      }
    >
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        className="size-72 items-center justify-center"
      >
        {GATHERING.map((face, index) => (
          <View
            key={face.id}
            className="absolute"
            style={{ left: HALF + face.x - face.size / 2, top: HALF + face.y - face.size / 2 }}
          >
            <Moment
              kind="gather"
              delay={index * STAGGER_MS}
              settled={settled}
              x={face.x * FROM}
              y={face.y * FROM}
            >
              <BotFace botId={face.id} hue={face.hue} size={face.size} />
            </Moment>
          </View>
        ))}
        <Moment kind="land" delay={500} settled={settled}>
          <View className="size-22 items-center justify-center rounded-3xl bg-elevated shadow-float">
            <Mark size={56} />
          </View>
        </Moment>
      </View>
      <Moment delay={WORDS_MS} settled={settled} className="mt-6">
        <StepTitle>{t("onboarding.welcome.title")}</StepTitle>
      </Moment>
      <Moment delay={WORDS_MS + 90} settled={settled} className="mt-2 max-w-96">
        <Text tone="ink-2" className="text-center">
          {t("onboarding.welcome.body")}
        </Text>
      </Moment>
    </Scene>
  );
}
