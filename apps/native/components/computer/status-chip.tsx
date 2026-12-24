import { computerChip } from "@novogent/core";
import { useComputerStatus } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Icon } from "@novogent/ui-native/components/icon";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Text } from "@novogent/ui-native/components/text";
import { Monitor } from "lucide-react-native";

import { go } from "@/lib/go";

import { PAGE_VIEWER } from "./screen-stream";

/**
 * The sign of a Bot's computer in its chat header: shown only while the computer is on or being
 * set up, and it opens the computer's page. A computer that is off or absent shows nothing.
 */
export function ComputerChip({ botId }: { botId: string }) {
  const { t } = useTranslation();
  const status = useComputerStatus(botId, PAGE_VIEWER, 5000);
  const chip = status.data ? computerChip(status.data) : null;
  if (!chip) return null;
  return (
    <Pressable
      testID="computer-chip"
      accessibilityRole="link"
      onPress={() => go(`/bots/${botId}/computer`)}
      hitSlop={8}
      className={`min-h-7 flex-row items-center gap-1.5 rounded-full px-2.5 ${
        chip.yours ? "bg-accent-soft" : "bg-fill-2"
      }`}
    >
      <Icon icon={Monitor} size={14} tone={chip.yours ? "ink" : "ink-2"} />
      <Text size="caption" tone={chip.yours ? "ink" : "ink-2"} strong numberOfLines={1}>
        {t(chip.key)}
      </Text>
    </Pressable>
  );
}
