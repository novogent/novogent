import { useTranslation } from "@novogent/i18n";
import { Link } from "expo-router";
import { Text, View } from "react-native";

export default function NotFound() {
  const { t } = useTranslation();
  return (
    <View className="flex-1 items-center justify-center gap-4 bg-bg p-6">
      <Text accessibilityRole="header" className="text-large text-ink">
        {t("phone.notFound.title")}
      </Text>
      <Link href="/" className="p-3 text-body text-ink underline">
        {t("phone.notFound.home")}
      </Link>
    </View>
  );
}
