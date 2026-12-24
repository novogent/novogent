import type { MessagingOverview } from "@novogent/api/schemas/messaging";
import { type ChannelSetupsState, channelStatus, countdown, linkSteps } from "@novogent/core";
import { useChannelCheck, useMessagingWords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import type { BotFaceState } from "@novogent/tokens";
import { Button } from "@novogent/ui-native/components/button";
import { Text } from "@novogent/ui-native/components/text";
import type { ReactNode } from "react";
import { Linking, View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { useWide } from "@/lib/device";

import { PlatformBadge } from "./glyph";

export { CHANNEL_NAMES, channelIssue } from "@novogent/core";
export { useMessagingWords, useNow } from "@novogent/core/queries";

/** The Bot a setup screen is about. */
export interface ScreenBot {
  id: string;
  name: string;
  hue: number;
}

/** What each channel's screen gets: the Bot, how its channels stand and the setups in flight. */
export interface SetupScreenProps {
  bot: ScreenBot;
  overview: MessagingOverview;
  setups: ChannelSetupsState;
  /** The channel's status, check, people and turn-off, shown once it is set up. */
  connected: ReactNode;
}

/**
 * A phone in the hand cannot scan its own screen, so a setup leads with the button that opens the
 * app instead of the code. An iPad stands beside the phone that scans it.
 */
export const usePhone = (): boolean => !useWide();

/** The Bot's face with the channel's badge at its corner. */
export function SetupHero({
  botId,
  hue,
  platform,
  state = "idle",
  size = 84,
}: {
  botId: string;
  hue: number;
  platform: string;
  state?: BotFaceState;
  size?: number;
}) {
  return (
    <View className="self-center">
      <BotFace botId={botId} hue={hue} size={size} state={state} />
      <View className="absolute -end-1.5 -bottom-1">
        <PlatformBadge platform={platform} size={Math.round(size * 0.36)} />
      </View>
    </View>
  );
}

export function Heading({ title, children }: { title: string; children?: string | null }) {
  return (
    <View className="items-center gap-1.5">
      <Text size="title" accessibilityRole="header" className="text-center">
        {title}
      </Text>
      {children ? (
        <Text size="subhead" tone="ink-2" className="max-w-80 text-center">
          {children}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * The numbered steps that link an app by its code. A phone cannot scan its own screen, so on a
 * phone Telegram opens from a button instead; `name` is the Bot the person goes back to.
 */
export function LinkSteps({
  app,
  phone = false,
  name = "",
}: {
  app: "telegram" | "whatsapp";
  phone?: boolean;
  name?: string;
}) {
  const { t } = useTranslation();
  return (
    <View accessibilityRole="list" className="w-full max-w-80 gap-2.5 self-center">
      {linkSteps(app, phone).map((key, index) => (
        <View key={key} accessible className="flex-row items-start gap-3">
          <View className="size-6 items-center justify-center rounded-full bg-fill-2">
            <Text size="caption" strong maxFontSizeMultiplier={1.3} className="tabular-nums">
              {index + 1}
            </Text>
          </View>
          <Text size="subhead" tone="ink-2" className="flex-1">
            {t(key, { name })}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** "Waiting for Telegram · 9:41", so the person knows it listens. */
export function Live({ label, left }: { label: string; left: number | null }) {
  const { t } = useTranslation();
  return (
    <View className="flex-row flex-wrap items-center justify-center gap-2.5">
      <View className="size-2 rounded-full bg-accent" />
      <Text size="footnote" strong accessibilityLiveRegion="polite">
        {label}
      </Text>
      {left !== null ? (
        <Text
          size="footnote"
          tone={left < 60_000 ? "ink" : "ink-2"}
          accessibilityLabel={t("messaging.code.expiresIn", { time: countdown(left) })}
          className="tabular-nums"
        >
          {countdown(left)}
        </Text>
      ) : null}
    </View>
  );
}

/** A link out to Telegram or WhatsApp, which the phone opens in their own app when it has it. */
export function OpenLink({
  href,
  children,
  primary = true,
}: {
  href: string;
  children: string;
  primary?: boolean;
}) {
  return (
    <Button
      accessibilityRole="link"
      variant={primary ? "primary" : "secondary"}
      size="lg"
      onPress={() => void Linking.openURL(href).catch(() => undefined)}
    >
      {children}
    </Button>
  );
}

const DOT = {
  on: "bg-success",
  settling: "bg-warning",
  problem: "bg-danger",
} as const;

/** The channel's status as a pill: a green light when on, amber while it settles, red when stuck. */
export function StatusPill({ channel }: { channel: Parameters<typeof channelStatus>[0] }) {
  const words = useMessagingWords();
  const { tone } = channelStatus(channel);
  return (
    <View className="flex-row items-center gap-2 self-center rounded-full bg-elevated px-3.5 py-1.5">
      <View
        className={`size-2 rounded-full ${tone in DOT ? DOT[tone as keyof typeof DOT] : "bg-fill-3"}`}
      />
      <Text
        testID="channel-status"
        size="footnote"
        tone="ink-2"
        accessibilityLiveRegion="polite"
        className="shrink"
      >
        {words.channel(channel)}
      </Text>
    </View>
  );
}

/** Hermes's own check of the channel, said in words under the button. */
export function CheckChannel({
  botId,
  channel,
  name,
}: {
  botId: string;
  /** Hermes's id for the platform. */
  channel: string;
  name: string;
}) {
  const { t } = useTranslation();
  const { checking, check, said } = useChannelCheck(botId, channel, name);
  return (
    <View className="items-center gap-1.5">
      <Button testID="channel-check" onPress={check} busy={checking}>
        {checking ? t("messaging.check.working") : t("messaging.check.action")}
      </Button>
      {said ? (
        <Text
          size="footnote"
          tone="ink-2"
          accessibilityLiveRegion="polite"
          className="max-w-80 text-center"
        >
          {said}
        </Text>
      ) : null}
    </View>
  );
}
