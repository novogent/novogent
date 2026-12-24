import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Text } from "@novogent/ui-native/components/text";
import { type ReactNode, useEffect, useRef } from "react";
import { AccessibilityInfo, ScrollView, type Text as NativeText, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { withUniwind } from "uniwind";

import { BackButton } from "@/components/back-button";

import { Moment } from "./moment";

export { Bloom } from "./moment";

const Scroll = withUniwind(KeyboardAwareScrollView);

/** A step's title, which a screen reader starts with whenever the words change. */
export function StepTitle({ children, className }: { children: string; className?: string }) {
  const heading = useRef<NativeText>(null);
  useEffect(() => {
    if (heading.current) AccessibilityInfo.sendAccessibilityEvent(heading.current, "focus");
  }, [children]);
  return (
    <Text
      ref={heading}
      size="large"
      accessibilityRole="header"
      className={`text-center ${className ?? ""}`}
    >
      {children}
    </Text>
  );
}

/**
 * The frame every welcome step shares, so moving through the flow changes only the content: one
 * narrow column, a centred title and line, Back at the top where the flow has a page before it, and
 * Skip whenever a step can be skipped.
 * `footer` is the step's main action, at the foot of the screen.
 */
export function StepFrame({
  title,
  body,
  onSkip,
  onBack,
  status,
  footer,
  children,
}: {
  title: string;
  body: string;
  onSkip?: () => void;
  onBack?: () => void;
  /** A line under the header that changes in place (a check running, what went wrong). */
  status?: ReactNode;
  footer?: ReactNode;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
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
      <View className="w-full max-w-120 flex-1 self-center px-5">
        <View className="h-14 flex-row items-center justify-between">
          {onBack ? <BackButton onPress={onBack} /> : <View />}
          {onSkip ? (
            <Button testID="skip" variant="quiet" onPress={onSkip}>
              {t("onboarding.skip")}
            </Button>
          ) : null}
        </View>
        <View className="gap-2 pt-4 pb-7">
          <Moment>
            <StepTitle>{title}</StepTitle>
          </Moment>
          <Moment delay={50}>
            <Text tone="ink-2" className="text-center">
              {body}
            </Text>
          </Moment>
          {status}
        </View>
        {children}
        {footer ? (
          <Moment delay={150} className="mt-auto gap-2 pt-8">
            {footer}
          </Moment>
        ) : null}
      </View>
    </Scroll>
  );
}

/**
 * A screen of the welcome with a moment in its middle and its action at the foot. A touch anywhere
 * calls `onTouch`, which settles the moment.
 */
export function Scene({
  onTouch,
  footer,
  children,
}: {
  onTouch?: () => void;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View className="flex-1 bg-bg" onTouchStart={onTouch}>
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          paddingTop: insets.top + 24,
          paddingBottom: Math.max(insets.bottom, 24),
        }}
      >
        <View className="w-full max-w-120 flex-1 self-center px-5">
          <View className="flex-1 items-center justify-center">{children}</View>
          {footer ? <View className="gap-2 pt-8">{footer}</View> : null}
        </View>
      </ScrollView>
    </View>
  );
}
