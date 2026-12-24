import { useTranslation } from "@novogent/i18n";
import { ArrowLeft, ArrowRight } from "lucide-react-native";
import type { ReactNode } from "react";
import { I18nManager, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { withUniwind } from "uniwind";

import { IconButton } from "./button";
import { Text } from "./text";

const Scroll = withUniwind(KeyboardAwareScrollView);

/**
 * A page on the grey ground: a bar with Back and its icon actions, the large title with an optional
 * line and main action, then its sections. The field in use stays above the keyboard. On an iPad the
 * column keeps the width of a page that is read.
 */
export function Page({
  title,
  intro,
  onBack,
  actions,
  action,
  below = 0,
  children,
}: {
  title: string;
  intro?: string;
  onBack?: () => void;
  /** Icon buttons at the end of the bar. */
  actions?: ReactNode;
  /** The page's main action, beside its title. */
  action?: ReactNode;
  /** Room under the content for what floats there, such as the tabs. */
  below?: number;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <View className="flex-1 bg-bg">
      <Scroll
        className="flex-1 bg-bg"
        contentContainerStyle={{
          paddingTop: insets.top,
          paddingBottom: insets.bottom + 24 + below,
        }}
        keyboardShouldPersistTaps="handled"
        bottomOffset={24}
      >
        <View className="w-full max-w-2xl self-center px-4">
          <View className="min-h-13 flex-row items-center justify-between">
            {onBack ? (
              <IconButton
                testID="back"
                icon={I18nManager.isRTL ? ArrowRight : ArrowLeft}
                label={t("common.back")}
                variant="raised"
                onPress={onBack}
              />
            ) : (
              <View />
            )}
            <View className="flex-row gap-2">{actions}</View>
          </View>
          <View className="flex-row flex-wrap items-center justify-between gap-3 px-1 pt-2 pb-4">
            <View className="shrink gap-1">
              <Text size="large" accessibilityRole="header">
                {title}
              </Text>
              {intro ? (
                <Text size="footnote" tone="ink-2">
                  {intro}
                </Text>
              ) : null}
            </View>
            {action}
          </View>
          <View className="gap-4">{children}</View>
        </View>
      </Scroll>
      {/* What scrolls goes under the page's ground there, not under the clock. */}
      <View
        pointerEvents="none"
        style={{ height: insets.top }}
        className="absolute inset-x-0 top-0 bg-bg"
      />
    </View>
  );
}
