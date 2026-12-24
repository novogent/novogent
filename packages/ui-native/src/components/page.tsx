import { useTranslation } from "@novogent/i18n";
import { ArrowLeft, ArrowRight } from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { I18nManager, View } from "react-native";
import { KeyboardAwareScrollView, KeyboardStickyView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { withUniwind } from "uniwind";

import { IconButton } from "./button";
import { Text } from "./text";

const Scroll = withUniwind(KeyboardAwareScrollView);

/**
 * A page on the grey ground: a bar with Back and its icon actions, the large title with an optional
 * line and main action, then its sections. The field in use stays above the keyboard. On an iPad the
 * column keeps the width of a page that is read, unless `full` gives it the screen's.
 */
export function Page({
  title,
  intro,
  onBack,
  start,
  actions,
  action,
  field,
  hero,
  lead,
  full = false,
  below = 0,
  footer,
  children,
}: {
  title: string;
  intro?: string;
  onBack?: () => void;
  /** At the start of the bar in place of Back, as the button that opens the menu. */
  start?: ReactNode;
  /** Icon buttons at the end of the bar. */
  actions?: ReactNode;
  /** The page's main action, beside its title. */
  action?: ReactNode;
  /** Takes the whole bar while it is there, as an open search does. */
  field?: ReactNode;
  /** Stands in the title's place and shows it itself, as a Bot's face over its name. */
  hero?: ReactNode;
  /** Stands between the title and the sections, as a switch between pages of one tab. */
  lead?: ReactNode;
  full?: boolean;
  /** Room under the content for what floats there, such as the tabs. */
  below?: number;
  /** Stays in view at the foot while the sections scroll, as the button that saves a long form. */
  footer?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [foot, setFoot] = useState(0);
  return (
    <View className="flex-1 bg-bg">
      <Scroll
        className="flex-1 bg-bg"
        contentContainerStyle={{
          paddingTop: insets.top,
          paddingBottom: (footer ? 0 : insets.bottom) + 24 + below,
        }}
        keyboardShouldPersistTaps="handled"
        // The foot stands on the keyboard, so the field in use stays above both.
        bottomOffset={24 + (footer ? foot : 0)}
      >
        <View className={`w-full self-center px-4 ${full ? "" : "max-w-2xl"}`}>
          <View className="min-h-13 flex-row items-center justify-between">
            {field ? (
              <View className="flex-1">{field}</View>
            ) : start ? (
              start
            ) : onBack ? (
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
            {field ? null : <View className="flex-row gap-2">{actions}</View>}
          </View>
          {hero ?? (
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
          )}
          {lead ? <View className="pb-4">{lead}</View> : null}
          <View className="gap-4">{children}</View>
        </View>
      </Scroll>
      {footer ? (
        <KeyboardStickyView
          offset={{ closed: 0, opened: insets.bottom }}
          onLayout={(event) => setFoot(event.nativeEvent.layout.height)}
        >
          <View className="bg-bg">
            <View
              style={{ paddingBottom: insets.bottom + 12 }}
              className={`w-full gap-2 self-center px-4 pt-2 ${full ? "" : "max-w-2xl"}`}
            >
              {footer}
            </View>
          </View>
        </KeyboardStickyView>
      ) : null}
      {/* What scrolls goes under the page's ground there, not under the clock. */}
      <View
        pointerEvents="none"
        style={{ height: insets.top }}
        className="absolute inset-x-0 top-0 bg-bg"
      />
    </View>
  );
}
