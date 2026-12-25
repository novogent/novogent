import {
  chatOnScreen,
  conversationOnScreen,
  needNoticeKey,
  type RosterRow,
  type RosterState,
} from "@novogent/core";
import {
  isReplying,
  useApi,
  useNeedNotices,
  useNotificationOffer,
  usePresence,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Text } from "@novogent/ui-native/components/text";
import * as Notifications from "expo-notifications";
import { useGlobalSearchParams, usePathname } from "expo-router";
import { useCallback, useEffect } from "react";
import { AppState, Platform, View } from "react-native";
import { useKeyboardState } from "react-native-keyboard-controller";
import Animated, { FadeInUp, FadeOutUp } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BotFace } from "@/components/bot-face";
import { useIsTalking } from "@/components/call/answered";
import { backTo } from "@/lib/go";
import { useInFront } from "@/lib/device";
import { offersPush, type PhonePush, usePhonePush, usePushSync } from "@/lib/push";
import { usePhoneNews } from "@/lib/push-news";
import { setOnScreen, takeReadNotes } from "@/lib/push-notes";
import { useNoteOpening } from "@/lib/push-opening";
import { startPresence, touched } from "@/lib/push-presence";
import { useSession } from "@/lib/session";

const inFront = () => AppState.currentState === "active";
/** A message on the phone leaves by itself, and the next one takes its place. */
const nothing = () => undefined;

/**
 * Notifications in the app frame, mounted once: keeps this phone signed up, tells the server where
 * the person is and which chat is on screen, opens what a pressed note is about, says when another
 * Bot starts needing the person, puts the count of what waits on the app's icon, and offers
 * notifications once, after the first reply lands.
 */
export function NotificationsLayer({ roster }: { roster: RosterState }) {
  const { t } = useTranslation();
  const { tell } = useApi();
  const { client, workspace } = useSession();
  const { id } = workspace;
  const path = usePathname();
  const { topic } = useGlobalSearchParams<{ topic?: string }>();
  const search = topic ? new URLSearchParams({ topic }).toString() : "";
  const viewing = chatOnScreen(path, search);
  const conversation = conversationOnScreen(path, search);
  const push = usePhonePush();

  usePushSync();
  const start = useCallback(() => startPresence(client, id), [client, id]);
  usePresence(start, {
    conversation,
    replying: isReplying(roster.rows, viewing),
    onCall: useIsTalking(),
  });
  useEffect(() => {
    setOnScreen(conversation);
    return () => setOnScreen(null);
  }, [conversation]);
  const front = useInFront();
  useEffect(() => {
    if (front && conversation !== null) void takeReadNotes(id, conversation).catch(nothing);
  }, [front, id, conversation]);
  usePhoneNews(roster, push.state === "on");
  useNoteOpening(roster, touched);

  const ready = roster.status === "ready" && roster.connected;
  useNeedNotices(ready ? roster : null, conversation, {
    inFront,
    dismiss: nothing,
    announce: (need) =>
      tell({
        text: t(needNoticeKey(need), { name: need.bot.name }),
        action: {
          label: t("notifications.toast.view"),
          onPress: () =>
            backTo(
              need.topic
                ? `/bots/${need.bot.id}?topic=${encodeURIComponent(need.topic)}`
                : `/bots/${need.bot.id}`,
            ),
        },
      }),
  });
  useAppBadge(ready ? roster.unreadCount + roster.waiting.length : null);

  const offer = useNotificationOffer(roster.rows, () => offersPush(id), inFront);
  // Beside the keyboard it would cover most of what is left, the field being written in too.
  const typing = useKeyboardState((state) => state.isVisible);
  // It stands over the page's top. A chat and the list go on under it; any other page has its title there.
  const roomy = conversation !== null || path === "/";
  if (!offer.bot || typing || !roomy) return null;
  return <NotificationOffer bot={offer.bot} push={push} onDone={offer.close} />;
}

/**
 * The number on the app's icon. Android counts the notes themselves, and the library takes a zero
 * there as a wish to clear every one of them.
 */
function useAppBadge(count: number | null) {
  useEffect(() => {
    if (Platform.OS !== "ios") return;
    return () => void Notifications.setBadgeCountAsync(0).catch(nothing);
  }, []);
  useEffect(() => {
    if (Platform.OS === "ios" && count !== null)
      void Notifications.setBadgeCountAsync(count).catch(nothing);
  }, [count]);
}

/**
 * "Get notified when a Bot finishes?", asked in the app's own words before the system asks in its
 * own: a small card under the page's bar, once, right after a reply lands. Allow asks the system;
 * Not now remembers the answer on this phone.
 */
function NotificationOffer({
  bot,
  push,
  onDone,
}: {
  bot: RosterRow["bot"];
  push: PhonePush;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const asking = push.state === "loading";
  return (
    <View
      pointerEvents="box-none"
      style={{ top: insets.top + 64 }}
      className="absolute inset-x-4 items-center"
    >
      <Animated.View
        entering={FadeInUp.duration(280)}
        exiting={FadeOutUp.duration(220)}
        accessibilityLiveRegion="polite"
        testID="push-offer"
        className="w-full max-w-md gap-2 rounded-3xl bg-elevated p-3 shadow-float"
      >
        <View className="flex-row items-center gap-3">
          <BotFace botId={bot.id} size={30} state="done" />
          <Text size="subhead" strong className="shrink">
            {t("notifications.offer.text")}
          </Text>
        </View>
        <View className="flex-row flex-wrap justify-end gap-1">
          <Button
            variant="quiet"
            testID="push-later"
            disabled={asking}
            onPress={() => {
              onDone();
              void push.turnOff();
            }}
          >
            {t("notifications.offer.later")}
          </Button>
          <Button
            variant="primary"
            testID="push-allow"
            busy={asking}
            onPress={() => void push.turnOn().then(onDone)}
          >
            {t("notifications.offer.allow")}
          </Button>
        </View>
      </Animated.View>
    </View>
  );
}
