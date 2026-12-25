import { type MemberView, useJoinNames } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { EmptyState } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { Hand } from "lucide-react-native";
import { View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { BotFace } from "@/components/bot-face";
import { swap } from "@/lib/go";

import { FaceRow } from "./faces";

/** A group with nothing said yet: its members together, and a first message to send. */
export function RoomEmpty({
  members,
  onIntroduce,
}: {
  members: readonly MemberView[];
  onIntroduce: (text: string) => void;
}) {
  const { t } = useTranslation();
  const joinNames = useJoinNames();
  return (
    <View className="items-center gap-3 px-4 pt-16">
      <FaceRow size={56} faces={members} />
      <Text size="footnote" tone="ink-2" className="mt-2 text-center">
        {t("groups.empty.here", { names: joinNames(members.map((member) => member.name)) })}
      </Text>
      <Text size="title" accessibilityRole="header" className="text-center">
        {t("groups.empty.title")}
      </Text>
      <Text size="subhead" tone="ink-2" className="max-w-96 text-center">
        {t("groups.empty.body")}
      </Text>
      <View className="mt-4">
        <Button
          testID="group-introduce"
          icon={Hand}
          onPress={() => onIntroduce(t("groups.empty.introduceText"))}
        >
          {t("groups.empty.introduce")}
        </Button>
      </View>
    </View>
  );
}

/** Placeholders while the conversation is read. */
export function RoomSkeleton() {
  const { t } = useTranslation();
  return (
    <Animated.View
      entering={FadeIn.delay(120).duration(220)}
      accessible
      accessibilityLabel={t("groups.loading")}
      accessibilityState={{ busy: true }}
      className="gap-6 px-4 pt-6"
    >
      {[0, 1, 2].map((index) => (
        <View key={index} className="gap-3">
          <View className="h-10 w-2/5 self-end rounded-2xl rounded-ee-sm bg-fill-2" />
          <View className="h-4 w-1/4 rounded-full bg-fill-2" />
          <View className="h-4 w-4/5 rounded-full bg-fill-1" />
        </View>
      ))}
    </Animated.View>
  );
}

/** The group is gone (deleted, or never there): say so and lead back to the Bots. */
export function RoomGone({ groupId }: { groupId: string }) {
  const { t } = useTranslation();
  return (
    <View testID="group-gone" className="flex-1 justify-center bg-bg px-5">
      <EmptyState
        art={<BotFace botId={groupId} size={64} state="offline" still />}
        title={t("groups.gone.title")}
        body={t("groups.gone.body")}
        action={<Button onPress={() => swap("/")}>{t("groups.gone.action")}</Button>}
      />
    </View>
  );
}

/** The conversation cannot be read right now; the person can try again. Offline it says only that. */
export function RoomCantOpen({ online, onRetry }: { online: boolean; onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <View accessibilityLiveRegion="polite" className="px-4 pt-10">
      <EmptyState
        title={t(online ? "groups.cantOpen.title" : "roster.state.offlineTitle")}
        body={t(online ? "groups.cantOpen.body" : "roster.state.offlineText")}
        action={<Button onPress={onRetry}>{t("chat.tryAgain")}</Button>}
      />
    </View>
  );
}
