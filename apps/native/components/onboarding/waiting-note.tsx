import type { SetupState } from "@novogent/api/schemas/setup";
import { useWaitingFor } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { Card } from "@novogent/ui-native/components/list";
import { Text } from "@novogent/ui-native/components/text";
import { Circle } from "lucide-react-native";
import { View } from "react-native";

import { BotFace } from "@/components/bot-face";

import { Moment } from "./moment";
import { Scene, StepTitle } from "./step";

/**
 * For someone other than the owner while the installation is still being set up: what is still to
 * come, and no step they cannot act on. The page moves on by itself when the owner is done.
 */
export function WaitingNote({
  state,
  onLookAround,
}: {
  state: SetupState;
  onLookAround: () => void;
}) {
  const { t } = useTranslation();
  const todo = useWaitingFor(state);
  return (
    <Scene
      footer={
        <Button testID="look-around" size="lg" onPress={onLookAround}>
          {t("onboarding.waiting.lookAround")}
        </Button>
      }
    >
      <BotFace botId={state.main.id} hue={hueForBot(state.main)} size={96} />
      <Moment className="mt-10">
        <StepTitle>{t("onboarding.waiting.title")}</StepTitle>
      </Moment>
      <Moment className="mt-2">
        <Text tone="ink-2" className="text-center">
          {t("onboarding.waiting.body")}
        </Text>
      </Moment>
      {todo.length > 0 ? (
        <Moment className="mt-6 w-full">
          <Card>
            {todo.map((item) => (
              <View key={item.key} className="flex-row items-center gap-2.5 px-4 py-2">
                <Icon icon={Circle} size={14} tone="ink-3" />
                <Text size="subhead" className="flex-1">
                  {item.text}
                </Text>
              </View>
            ))}
          </Card>
        </Moment>
      ) : null}
    </Scene>
  );
}
