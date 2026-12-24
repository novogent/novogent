import { Card } from "@novogent/ui-native/components/list";
import { Text } from "@novogent/ui-native/components/text";
import type { ReactNode } from "react";
import { View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { withUniwind } from "uniwind";

import { BackButton } from "@/components/back-button";
import { Mark } from "@/components/mark";

const Scroll = withUniwind(KeyboardAwareScrollView);

/**
 * The frame of every screen before a workspace opens: Novogent's mark over a centred title and
 * line, then the screen's white card. `onBack` puts Back at the top, `lead` stands over the card
 * and `foot` under it.
 */
export function StartPage({
  title,
  titleId,
  intro,
  introId,
  onBack,
  backId,
  lead,
  foot,
  children,
}: {
  title?: string;
  /** The title's test id, by which a spec knows the screen. */
  titleId?: string;
  intro?: string;
  introId?: string;
  onBack?: () => void;
  backId?: string;
  lead?: ReactNode;
  foot?: ReactNode;
  children?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Scroll
      className="flex-1 bg-bg"
      contentContainerStyle={{
        flexGrow: 1,
        paddingTop: insets.top,
        paddingBottom: Math.max(insets.bottom, 24),
      }}
      keyboardShouldPersistTaps="handled"
      bottomOffset={24}
    >
      <View className="w-full max-w-md flex-1 self-center px-5">
        <View className="min-h-14 flex-row items-center">
          {onBack ? <BackButton testID={backId} onPress={onBack} /> : null}
        </View>
        <View className="flex-1 justify-center gap-7 py-6">
          <View className="items-center">
            <View className="size-16 items-center justify-center rounded-2xl bg-elevated shadow-card">
              <Mark size={40} />
            </View>
            {title ? (
              <Text
                testID={titleId}
                accessibilityRole="header"
                size="large"
                className="mt-5 text-center"
              >
                {title}
              </Text>
            ) : null}
            {intro ? (
              <Text
                testID={introId}
                tone="ink-2"
                accessibilityLiveRegion={title ? undefined : "polite"}
                className="mt-2 text-center"
              >
                {intro}
              </Text>
            ) : null}
          </View>
          {lead}
          {children ? <Card className="gap-4 p-5">{children}</Card> : null}
          {foot ? <View className="gap-3">{foot}</View> : null}
        </View>
      </View>
    </Scroll>
  );
}
