import { useTranslation } from "@novogent/i18n";
import { Icon } from "@novogent/ui-native/components/icon";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Text } from "@novogent/ui-native/components/text";
import { ArrowDown } from "lucide-react-native";
import { View } from "react-native";

/**
 * Takes the reader back to a conversation's newest line. It floats above its dock, so showing or
 * hiding it never resizes the conversation and moves no line on screen.
 */
export function LatestButton({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation();
  return (
    // Stands on the box's top edge: `bottom-full` leaves the box's own padding out of its height.
    <View pointerEvents="box-none" className="absolute inset-x-0 top-0 h-0">
      <View pointerEvents="box-none" className="absolute inset-x-0 bottom-0 items-center pb-3">
        <Pressable
          testID="latest"
          onPress={onClick}
          className="min-h-11 flex-row items-center gap-1.5 rounded-full bg-elevated px-4 shadow-float"
        >
          <Icon icon={ArrowDown} size={16} />
          <Text size="footnote" strong>
            {t("chat.latest")}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
