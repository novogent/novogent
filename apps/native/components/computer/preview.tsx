import type { AvailableComputer } from "@novogent/api/schemas/computer";
import { useComputerStill } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Icon } from "@novogent/ui-native/components/icon";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Text } from "@novogent/ui-native/components/text";
import { EyeOff, Maximize2, Monitor } from "lucide-react-native";
import { Image, View } from "react-native";

import { useInFront } from "@/lib/device";

/**
 * The computer's screen, small: a still that refreshes every two seconds while the Bot has it, a
 * quiet hidden notice while a person has it (Hermes sends no picture then), and nothing but the
 * screen's shape while it is off. Pressing it opens the live view when the computer is on.
 */
export function ComputerPreview({
  botId,
  name,
  status,
  onOpen,
  tag,
}: {
  botId: string;
  name: string;
  status: AvailableComputer;
  onOpen?: () => void;
  /** The words on the picture's tag: the state, or "Live". */
  tag: string;
}) {
  const { t } = useTranslation();
  const watching = status.running && status.control === "bot";
  const still = useComputerStill(botId, useInFront() && watching);
  const picture = watching ? still : null;
  const hidden = status.running && status.control !== "bot";
  const notice = hidden ? t("computer.preview.hidden") : t("computer.preview.waiting");
  const body = (
    <View
      style={{ aspectRatio: status.size.width / status.size.height }}
      className="w-full overflow-hidden rounded-lg border border-line-strong bg-sunken"
    >
      {picture ? (
        <Image
          source={{ uri: picture }}
          accessible={!onOpen}
          accessibilityLabel={t("computer.preview.alt", { name })}
          // A new still takes the last one's place without a flash.
          fadeDuration={0}
          className="size-full"
        />
      ) : (
        <View className="flex-1 items-center justify-center gap-2 px-6">
          {status.running ? (
            <>
              {hidden ? <Icon icon={EyeOff} size={24} tone="ink-2" /> : null}
              <Text size="footnote" tone="ink-2" className="max-w-72 text-center">
                {notice}
              </Text>
            </>
          ) : (
            <Icon icon={Monitor} size={32} tone="ink-3" />
          )}
        </View>
      )}
      {/* The state is the page's heading too, so the tag is for the eye only. */}
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        className="absolute start-2.5 bottom-2.5 min-h-7 max-w-4/5 flex-row items-center gap-1.5 rounded-full bg-elevated px-2.5"
      >
        {status.running ? (
          <View className={`size-2 rounded-full ${watching ? "bg-success" : "bg-warning"}`} />
        ) : null}
        <Text size="caption" strong numberOfLines={1} className="shrink">
          {tag}
        </Text>
      </View>
      {onOpen ? (
        <View className="absolute end-2.5 top-2.5 size-8 items-center justify-center rounded-full bg-elevated">
          <Icon icon={Maximize2} size={14} />
        </View>
      ) : null}
    </View>
  );
  if (!onOpen) return body;
  return (
    <Pressable
      testID="computer-preview"
      accessibilityLabel={t("computer.preview.open", { name })}
      accessibilityHint={picture ? undefined : notice}
      onPress={onOpen}
    >
      {body}
    </Pressable>
  );
}
