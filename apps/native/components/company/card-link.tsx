import { useTranslation } from "@novogent/i18n";
import { Icon } from "@novogent/ui-native/components/icon";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Text } from "@novogent/ui-native/components/text";
import { ChevronLeft, ChevronRight, SquareKanban } from "lucide-react-native";
import { I18nManager } from "react-native";

import { go } from "@/lib/go";

/** Open the board card a report or reminder refers to. */
export function CompanyCardLink({ cardId }: { cardId: string }) {
  const { t } = useTranslation();
  const label = t("company.reports.card", { id: cardId });
  return (
    <Pressable
      testID={`report-card-${cardId}`}
      accessibilityRole="link"
      accessibilityLabel={label}
      onPress={() => go(`/board/${encodeURIComponent(cardId)}`)}
      className="min-h-12 flex-row items-center gap-2.5 rounded-xl bg-fill-1 px-3.5 py-2"
    >
      <Icon icon={SquareKanban} tone="ink-2" />
      <Text numberOfLines={2} className="flex-1">
        {label}
      </Text>
      <Icon icon={I18nManager.isRTL ? ChevronLeft : ChevronRight} size={16} tone="ink-3" />
    </Pressable>
  );
}
