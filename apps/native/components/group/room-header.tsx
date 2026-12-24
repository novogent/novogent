import type { MemberView } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import type { BotFaceState } from "@novogent/tokens";
import { IconButton } from "@novogent/ui-native/components/button";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Text } from "@novogent/ui-native/components/text";
import { ArrowLeft, ArrowRight, Ellipsis } from "lucide-react-native";
import { I18nManager, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { back } from "@/lib/go";

import { FaceRow } from "./faces";

/**
 * The group's bar: back on phones, the members' faces (whoever has the floor steps forward), the
 * group's name and what happens in it now. The name opens the group's sheet.
 */
export function RoomHeader({
  name,
  members,
  faces,
  speaking,
  line,
  showBack,
  onOpenSheet,
}: {
  name: string;
  members: readonly MemberView[];
  faces: Record<string, BotFaceState>;
  speaking: string | null;
  line: { text: string; about: MemberView | null };
  showBack: boolean;
  onOpenSheet: () => void;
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
        <View className="flex-1">
          <Pressable
            testID="group-title"
            accessibilityLabel={[t("groups.heading", { name }), line.text].join(", ")}
            accessibilityHint={t("groups.sheet.open")}
            onPress={onOpenSheet}
            className="min-h-control-md flex-row items-center gap-2.5"
          >
            <FaceRow
              size={34}
              speaking={speaking}
              faces={members.map(({ id, hue }) => ({ id, hue, state: faces[id] ?? "idle" }))}
            />
            <View className="flex-1">
              <Text size="subhead" strong numberOfLines={1}>
                {name}
              </Text>
              <Text
                size="caption"
                tone={line.about ? "ink" : "ink-2"}
                strong={line.about !== null}
                numberOfLines={1}
                accessibilityLiveRegion="polite"
              >
                {line.text}
              </Text>
            </View>
          </Pressable>
        </View>
        <IconButton
          testID="group-menu"
          icon={Ellipsis}
          label={t("groups.sheet.open")}
          variant="raised"
          onPress={onOpenSheet}
        />
      </View>
    </View>
  );
}
