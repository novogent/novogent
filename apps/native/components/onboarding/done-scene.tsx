import type { Bot } from "@novogent/api/schemas/bots";
import { useTranslation } from "@novogent/i18n";
import { type BotFaceState, hueForBot } from "@novogent/tokens";
import { Button } from "@novogent/ui-native/components/button";
import { Text } from "@novogent/ui-native/components/text";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { BotFace } from "@/components/bot-face";

import { Moment } from "./moment";
import { Bloom, Scene, StepTitle } from "./step";

/** How long the new face looks delighted before it rests. */
const DONE_MS = 1600;

/**
 * The welcome's last beat: the first Bot lands with a small bounce over a bloom, says it is ready,
 * and its chat is one tap away.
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
  const [state, setState] = useState<BotFaceState>("done");
  useEffect(() => {
    const timer = setTimeout(() => setState("idle"), DONE_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    <Scene
      footer={
        <Moment delay={480}>
          <Button testID="start-chat" variant="primary" size="lg" onPress={onStart}>
            {t("onboarding.done.start")}
          </Button>
        </Moment>
      }
    >
      <View className="size-28">
        <Bloom delay={350} />
        <Moment kind="land">
          <BotFace botId={bot.id} hue={hueForBot(bot)} size={112} state={state} />
        </Moment>
      </View>
      <Moment delay={260} className="mt-10 max-w-88">
        <StepTitle>
          {t(needsModel ? "onboarding.done.meet" : "onboarding.done.title", { name: bot.name })}
        </StepTitle>
      </Moment>
      <Moment delay={330} className="mt-2 max-w-72">
        <Text tone="ink-2" className="text-center">
          {t(needsModel ? "onboarding.done.needsModel" : "onboarding.done.body")}
        </Text>
      </Moment>
    </Scene>
  );
}
