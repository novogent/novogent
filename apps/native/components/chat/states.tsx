import type { RosterRow } from "@novogent/core";
import { useTopicName, useTopics } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { ListGroup, Row } from "@novogent/ui-native/components/list";
import { Page } from "@novogent/ui-native/components/page";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { EmptyState } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import {
  CalendarClock,
  CalendarDays,
  Lightbulb,
  Mail,
  Newspaper,
  PenLine,
} from "lucide-react-native";
import { View } from "react-native";
import Animated, { FadeInDown, ReduceMotion } from "react-native-reanimated";

import { BotFace } from "@/components/bot-face";
import { back, backTo, go } from "@/lib/go";

const rise = (delay: number) =>
  FadeInDown.delay(delay).duration(240).reduceMotion(ReduceMotion.System);

/**
 * A chat with nothing in it yet: the Bot's face, hello, its role and a few ways to start. A Bot made
 * by chat asks what it should do instead, with a few jobs to start from.
 */
export function EmptyChat({
  botId,
  hue,
  name,
  role,
  settingUp = false,
  onStarter,
}: {
  botId: string;
  hue: number;
  name: string;
  role?: string;
  settingUp?: boolean;
  onStarter: (text: string) => void;
}) {
  const { t } = useTranslation();
  const starters = settingUp
    ? [
        { icon: Newspaper, text: t("chat.setup.starters.news") },
        { icon: Mail, text: t("chat.setup.starters.email") },
        { icon: CalendarClock, text: t("chat.setup.starters.week") },
      ]
    : [
        { icon: CalendarDays, text: t("chat.starters.plan") },
        { icon: Lightbulb, text: t("chat.starters.explain") },
        { icon: PenLine, text: t("chat.starters.write") },
      ];
  const line = settingUp ? t("chat.setup.hint") : role;
  return (
    <View testID="chat-empty" className="items-center gap-3 pt-16">
      <BotFace botId={botId} hue={hue} size={96} featured />
      <Text size="title" accessibilityRole="header" className="text-center">
        {settingUp ? t("chat.setup.title", { name }) : t("chat.hello", { name })}
      </Text>
      {line ? (
        <Text size="subhead" tone="ink-2" className="max-w-96 text-center">
          {line}
        </Text>
      ) : null}
      <View
        accessibilityLabel={t("chat.starters.label")}
        className="mt-4 flex-row flex-wrap justify-center gap-2"
      >
        {starters.map(({ icon, text }, index) => (
          <Animated.View key={text} entering={rise(120 + 50 * index)} className="max-w-full">
            <Pressable
              testID={`starter-${index}`}
              onPress={() => onStarter(text)}
              className="min-h-11 flex-row items-center gap-2 rounded-full bg-fill-1 px-4 py-2"
            >
              <Icon icon={icon} size={16} />
              <Text size="subhead" className="shrink">
                {text}
              </Text>
            </Pressable>
          </Animated.View>
        ))}
      </View>
    </View>
  );
}

/** Bubble-shaped placeholders while the history is read. */
export function ChatSkeleton() {
  const { t } = useTranslation();
  return (
    <View
      accessible
      accessibilityLabel={t("chat.loading")}
      accessibilityState={{ busy: true }}
      className="gap-6 pt-6"
    >
      {[0, 1, 2].map((index) => (
        <View key={index} className="gap-3">
          <View className="h-10 w-2/5 self-end rounded-xl rounded-ee-sm bg-fill-2" />
          <View className="h-4 w-4/5 rounded-full bg-fill-2" />
          <View className="h-4 w-3/5 rounded-full bg-fill-1" />
        </View>
      ))}
    </View>
  );
}

/** The Bot is gone (deleted, or never existed): say so and lead back to the Bots. */
export function BotGone({ botId }: { botId: string }) {
  const { t } = useTranslation();
  return (
    <Page title={botId} onBack={() => back()}>
      <EmptyState
        art={<BotFace botId={botId} size={64} state="offline" />}
        title={t("chat.notFound.title")}
        body={t("chat.notFound.body")}
        action={<Button onPress={() => backTo("/")}>{t("chat.notFound.action")}</Button>}
      />
    </Page>
  );
}

/**
 * The person sees the Bot, for its work, its settings or conversations with others, and was not
 * given a chat of their own with it. The conversations they share stand below.
 */
export function ChatNotGiven({ row }: { row: RosterRow }) {
  const { t } = useTranslation();
  const name = useTopicName();
  const shared = useTopics(row.id, { enabled: row.can.share }).data ?? [];
  return (
    <Page title={row.bot.name} onBack={() => back()}>
      <EmptyState
        art={<BotFace botId={row.id} hue={hueForBot(row.bot)} size={64} />}
        title={t("chat.notGiven.title", { name: row.bot.name })}
        body={t("chat.notGiven.body")}
        action={
          row.can.manage || row.can.assign ? (
            <Button onPress={() => go(`/bots/${row.id}/about`)}>
              {t("chat.notGiven.settings")}
            </Button>
          ) : (
            <Button onPress={() => backTo("/")}>{t("chat.notFound.action")}</Button>
          )
        }
      />
      {shared.length > 0 ? (
        <ListGroup title={t("chat.notGiven.shared")}>
          {shared.map((topic) => (
            <Row
              key={topic.id}
              title={name(topic)}
              opens
              onPress={() => go(`/bots/${row.id}?topic=${encodeURIComponent(topic.id)}`)}
            />
          ))}
        </ListGroup>
      ) : null}
    </Page>
  );
}

/** The chat cannot be opened right now; the person can try again. Offline it says only that. */
export function CantOpen({
  botId,
  hue,
  detail,
  online,
  onRetry,
}: {
  botId: string;
  hue: number;
  detail?: string | null;
  online: boolean;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  return (
    <View accessibilityLiveRegion="polite" className="pt-10">
      <EmptyState
        art={<BotFace botId={botId} hue={hue} size={64} state="offline" />}
        title={t(online ? "chat.cantOpen.title" : "roster.state.offlineTitle")}
        body={online ? (detail ?? t("chat.cantOpen.body")) : t("roster.state.offlineText")}
        action={<Button onPress={onRetry}>{t("chat.tryAgain")}</Button>}
      />
    </View>
  );
}
