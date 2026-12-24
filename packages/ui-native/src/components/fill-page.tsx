import { useTranslation } from "@novogent/i18n";
import { ArrowLeft, ArrowRight } from "lucide-react-native";
import type { ReactNode } from "react";
import { I18nManager, View } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { IconButton } from "./button";
import { Text } from "./text";

/**
 * A page whose content takes the rest of the screen and scrolls by itself, such as a company app: a
 * bar with Back, the title in one line and its icon actions, then the content above the keyboard.
 */
export function FillPage({
  title,
  onBack,
  actions,
  children,
}: {
  title: string;
  onBack: () => void;
  /** Icon buttons at the end of the bar. */
  actions?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <View style={{ paddingTop: insets.top }} className="flex-1 bg-bg">
        <View className="min-h-13 flex-row items-center gap-3 px-4 pb-2">
          <IconButton
            testID="back"
            icon={I18nManager.isRTL ? ArrowRight : ArrowLeft}
            label={t("common.back")}
            variant="raised"
            onPress={onBack}
          />
          <Text size="title" accessibilityRole="header" numberOfLines={1} className="flex-1">
            {title}
          </Text>
          <View className="flex-row gap-2">{actions}</View>
        </View>
        <View style={{ paddingBottom: insets.bottom }} className="flex-1 gap-3">
          {children}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
