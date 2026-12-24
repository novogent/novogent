import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Text } from "@novogent/ui-native/components/text";
import { router } from "expo-router";
import { View } from "react-native";

export default function NotFound() {
  const { t } = useTranslation();
  return (
    <View className="flex-1 items-center justify-center gap-4 bg-bg p-6">
      <Text size="large" accessibilityRole="header" className="text-center">
        {t("phone.notFound.title")}
      </Text>
      <Button onPress={() => router.replace("/")}>{t("phone.notFound.home")}</Button>
    </View>
  );
}
