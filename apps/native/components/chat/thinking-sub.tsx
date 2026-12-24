import { THINKING_LEVELS, type Thinking } from "@novogent/api/schemas/models";
import { useChatThinking } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Row } from "@novogent/ui-native/components/list";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Sparkles } from "lucide-react-native";
import { useRef } from "react";
import { View } from "react-native";

/**
 * How hard the Bot thinks, a sheet the chat menu opens, with the way to its model below the levels.
 */
export function ThinkingSub({
  botId,
  name,
  thinking,
  open,
  onClose,
  onChangeModel,
}: {
  botId: string;
  name: string;
  /** The open chat's thinking level, as the chat's info reports it. */
  thinking: Thinking | undefined;
  open: boolean;
  onClose: () => void;
  onChangeModel: () => void;
}) {
  const { t } = useTranslation();
  const { level, choose } = useChatThinking(botId, name, thinking);
  const toModel = useRef(false);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      onGone={() => {
        if (toModel.current) onChangeModel();
        toModel.current = false;
      }}
      title={t("chat.tools.thinking")}
      footer={
        <Button
          testID="change-model"
          size="lg"
          icon={Sparkles}
          onPress={() => {
            toModel.current = true;
            onClose();
          }}
        >
          {t("chat.tools.changeModel")}
        </Button>
      }
    >
      <View accessibilityRole="radiogroup" className="px-1">
        {THINKING_LEVELS.map((each) => (
          <Row
            key={each}
            testID={`thinking-${each}`}
            title={t(`models.levels.${each}`)}
            subtitle={t(`models.hints.${each}`, { name })}
            chosen={each === level}
            onPress={() => {
              choose(each);
              onClose();
            }}
          />
        ))}
      </View>
    </Sheet>
  );
}
