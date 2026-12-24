import type { ReactNode } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BackButton } from "@/components/back-button";
import { back } from "@/lib/go";

/** The bar over a conversation: back on phones, then its name and actions, with `below` under them. */
export function TopBar({
  showBack,
  below,
  children,
}: {
  showBack: boolean;
  below?: ReactNode;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top }} className="bg-bg">
      <View className="min-h-14 w-full max-w-2xl flex-row items-center gap-2 self-center px-4">
        {showBack ? <BackButton onPress={() => back("/")} /> : null}
        {children}
      </View>
      {below}
    </View>
  );
}
