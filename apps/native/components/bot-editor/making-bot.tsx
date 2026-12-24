import type { BotMakeStep } from "@novogent/api/schemas/bots";
import { type Making, type MakingFace, stepRows } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Card } from "@novogent/ui-native/components/list";
import { Text } from "@novogent/ui-native/components/text";
import { useEffect, useState } from "react";
import { AccessibilityInfo, View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { Bloom } from "@/components/onboarding/step";
import { StepList } from "@/components/step-list";

/** When the screen adds that the wait is normal; Hermes takes up to a minute for a new Bot. */
const SLOW_MS = 20_000;

/**
 * The new Bot while Hermes sets it up: its face at work, what it takes as a list that fills in as
 * the server reports each step, and, past 20 s, that the wait is normal. Once made, the face is
 * glad over a bloom. A screen reader hears the title and each step as it starts.
 */
export function MakingBot({ making }: { making: Making<MakingFace, BotMakeStep> }) {
  const { t } = useTranslation();
  const { subject, step, made } = making;
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, []);
  const title = made
    ? t("botEditor.making.ready", { name: subject.name })
    : t("botEditor.making.title", { name: subject.name });
  const said = step
    ? t("botEditor.making.now", { step: t(`botEditor.making.steps.${step}`) })
    : title;
  useEffect(() => AccessibilityInfo.announceForAccessibility(said), [said]);

  return (
    <View testID={made ? "bot-made" : "bot-making"} className="items-center pt-4 pb-6">
      <View className="size-32 items-center justify-center">
        {made ? <Bloom /> : null}
        <BotFace
          botId={subject.botId}
          hue={subject.hue}
          size={96}
          state={made ? "done" : "working"}
          {...(subject.look ? { look: subject.look } : {})}
          image={subject.image}
        />
      </View>
      <Text size="headline" accessibilityRole="header" className="mt-6 max-w-96 text-center">
        {title}
      </Text>
      <Text tone="ink-2" className="mt-2 max-w-96 text-center">
        {t("botEditor.making.body", { name: subject.name })}
      </Text>
      {making.steps.length > 0 ? (
        <View className="mt-6 w-full max-w-96">
          <Card>
            <View className="px-4">
              <StepList steps={stepRows(making, (each) => t(`botEditor.making.steps.${each}`))} />
            </View>
          </Card>
        </View>
      ) : null}
      {slow && !made ? (
        <Text size="footnote" tone="ink-2" className="mt-4 max-w-96 text-center">
          {t("botEditor.making.slow")}
        </Text>
      ) : null}
    </View>
  );
}
