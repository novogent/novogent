import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { View } from "react-native";

/** How many rows a page draws at once: it scrolls as a whole, so each one costs from the start. */
const AT_ONCE = 200;

/** The first rows of a list, or all of them once the person asked. */
export function useFirst<T>(list: readonly T[], all: boolean) {
  const shown = all ? list : list.slice(0, AT_ONCE);
  return { shown, more: shown.length < list.length };
}

export function MoreButton({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  return (
    <View className="items-center">
      <Button testID="see-all" onPress={onPress}>
        {t("files.seeAll")}
      </Button>
    </View>
  );
}
