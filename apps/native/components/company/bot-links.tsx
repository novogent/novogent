import type { LinkDirection } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Icon } from "@novogent/ui-native/components/icon";
import { Text } from "@novogent/ui-native/components/text";
import { ArrowLeft, ArrowLeftRight, ArrowRight, type LucideIcon } from "lucide-react-native";
import { View } from "react-native";

const DIRECTION_ICON: Record<LinkDirection, LucideIcon> = {
  sends: ArrowLeft,
  receives: ArrowRight,
  both: ArrowLeftRight,
};

/** On a Bot's card in the chart: which way messages may go between it and the picked Bot. */
export function LinkTag({ direction, name }: { direction: LinkDirection; name: string }) {
  const { t } = useTranslation();
  return (
    <View
      testID={`link-${direction}`}
      accessible
      accessibilityLabel={t(`company.access.tagFull.${direction}`, { name })}
      className="absolute -top-2.5 end-3 min-h-5 flex-row items-center gap-1 rounded-full bg-accent px-2"
    >
      <Icon icon={DIRECTION_ICON[direction]} size={12} tone="accent-ink" />
      <Text size="caption" tone="accent-ink">
        {t(`company.access.tag.${direction}`)}
      </Text>
    </View>
  );
}
