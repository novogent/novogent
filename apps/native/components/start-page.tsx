import type { ReactNode } from "react";
import { View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { withUniwind } from "uniwind";

import { Mark } from "@/components/mark";

const Scroll = withUniwind(KeyboardAwareScrollView);

/** The frame of every screen before a workspace opens: the mark above one narrow column. */
export function StartPage({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <Scroll
      className="flex-1 bg-bg"
      contentContainerStyle={{
        flexGrow: 1,
        justifyContent: "center",
        paddingTop: insets.top + 24,
        paddingBottom: insets.bottom + 24,
      }}
      keyboardShouldPersistTaps="handled"
      bottomOffset={24}
    >
      <View className="w-full max-w-md gap-6 self-center px-6">
        <Mark size={64} />
        {children}
      </View>
    </Scroll>
  );
}
