import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui-native/components/button";
import { ArrowLeft, ArrowRight } from "lucide-react-native";
import type { ReactNode } from "react";
import { I18nManager, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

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
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top }} className="bg-bg">
      <View className="min-h-14 w-full max-w-2xl flex-row items-center gap-2 self-center px-4">
        {showBack ? (
          <IconButton
            testID="back"
            icon={I18nManager.isRTL ? ArrowRight : ArrowLeft}
            label={t("common.back")}
            variant="raised"
            onPress={() => back("/")}
          />
        ) : null}
        {children}
      </View>
      {below}
    </View>
  );
}
