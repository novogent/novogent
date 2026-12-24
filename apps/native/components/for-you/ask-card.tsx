import { useAskerOf, type AskKind } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Text } from "@novogent/ui-native/components/text";
import { useLargeText } from "@novogent/ui-native/large-text";
import type { ReactNode } from "react";
import { View } from "react-native";
import Animated, { FadeInDown, useReducedMotion } from "react-native-reanimated";

import { BotFace } from "@/components/bot-face";
import { useShell } from "@/components/shell/shell-context";

/** The lime tag naming what a card asks of the person, or other words in its place (a suggestion). */
export function AskTag(says: { kind: AskKind; label?: never } | { kind?: never; label: string }) {
  const { t } = useTranslation();
  return (
    <View className="min-h-5.5 justify-center rounded-full bg-highlight px-2">
      <Text size="footnote" strong tone="highlight-ink">
        {says.kind ? t(`roster.tag.${says.kind}`) : says.label}
      </Text>
    </View>
  );
}

/**
 * The Bot a card speaks for: its name, its hue and the line under its name, the roster section
 * it is filed under and how long ago it asked.
 */
export const useAsker = (botId: string | null, at: number | null) =>
  useAskerOf(useShell().roster.sections, botId, at);

/** The roster section a Bot is filed under, by its name; null for a Bot filed nowhere. */
export const useBotSection = (botId: string | null): string | null => useAsker(botId, null).section;

/** Words given as text take the card's type; anything else is drawn as it is. */
function Words({
  children,
  ...type
}: Pick<Parameters<typeof Text>[0], "size" | "tone" | "strong"> & { children: ReactNode }) {
  return typeof children === "string" ? (
    <Text selectable {...type}>
      {children}
    </Text>
  ) : (
    children
  );
}

/** A card that comes into a chat rises into its place once; with reduced motion it only appears. */
export function Rise({ children }: { children: ReactNode }) {
  const still = useReducedMotion();
  return (
    <Animated.View entering={still ? undefined : FadeInDown.duration(260)}>
      {children}
    </Animated.View>
  );
}

/**
 * An ask as the permission card draws it: the asker's 40 px face beside its name, where it sits
 * and the tag, then what it asks with its detail under it, and the answers lined up with the
 * words. `question` draws the question card instead: a 28 px face in one line with the name, where
 * it sits and the tag, the question as the heading, and the answers the card's width.
 * Every card that waits on a person (For you, a chat, the Hub) is drawn in it; `label` names it,
 * and `children` hold an answer form under the words.
 */
export function AskFrame({
  face,
  name,
  meta,
  kind,
  text,
  detail,
  status,
  actions,
  label,
  ask,
  question = false,
  children,
}: {
  face: ReactNode;
  name: string;
  meta: string;
  kind: AskKind;
  text: ReactNode;
  detail?: ReactNode;
  status?: ReactNode;
  actions?: ReactNode;
  label?: string;
  /** What a Bot's ask is, by Hermes's kind, for the tests of the app. */
  ask?: string;
  question?: boolean;
  children?: ReactNode;
}) {
  const large = useLargeText();
  const inset = question || large ? "" : "ps-13";
  const head = (
    <View className={`gap-x-1.5 ${large ? "items-start gap-y-1" : "flex-row items-center"}`}>
      <Text
        size={question ? "body" : "title"}
        strong
        numberOfLines={large ? 3 : 1}
        className="shrink"
      >
        {name}
      </Text>
      <Text
        size="footnote"
        tone={question ? "ink-2" : "ink-3"}
        numberOfLines={large ? 3 : 1}
        className={large ? "" : "flex-1"}
      >
        {meta}
      </Text>
      <AskTag kind={kind} />
    </View>
  );
  return (
    <View
      testID={ask ? `ask-${ask}` : undefined}
      accessibilityLabel={label}
      className="rounded-3xl bg-elevated p-4 shadow-card"
    >
      {question ? (
        <>
          <View className="flex-row items-center gap-2">
            {face}
            <View className="flex-1">{head}</View>
          </View>
          <View className="mt-3 gap-0.5">
            <Words size="title">{text}</Words>
            {detail ? (
              <Words size="subhead" tone="ink-2">
                {detail}
              </Words>
            ) : null}
          </View>
          {status}
        </>
      ) : (
        <View className="flex-row items-start gap-3">
          {face}
          <View className="flex-1">
            {head}
            <View className="mt-1 gap-0.5">
              <Words>{text}</Words>
              {detail ? (
                <Words size="subhead" tone="ink-2">
                  {detail}
                </Words>
              ) : null}
            </View>
            {status}
          </View>
        </View>
      )}
      {children ? <View className={`mt-3 ${inset}`}>{children}</View> : null}
      {actions ? <View className={`mt-3 flex-row flex-wrap gap-2 ${inset}`}>{actions}</View> : null}
    </View>
  );
}

/**
 * An answered card as the drawings close one: the face, what was done and what follows, and its
 * `action` (Undo) at the end of the line.
 */
export function AskDone({
  botId,
  hue,
  title,
  line,
  action,
  children,
}: {
  botId: string;
  hue: number;
  title: string;
  line?: string | null;
  action?: ReactNode;
  children?: ReactNode;
}) {
  const large = useLargeText();
  return (
    <View testID="answered" className="overflow-hidden rounded-3xl bg-elevated shadow-card">
      <View className={`gap-3 px-3.5 py-3 ${large ? "items-start" : "flex-row items-center"}`}>
        <BotFace botId={botId} hue={hue} size={40} state="done" />
        <View
          accessible
          accessibilityLiveRegion="polite"
          accessibilityLabel={[title, line].filter(Boolean).join(". ")}
          className={large ? "self-stretch" : "flex-1"}
        >
          <Text strong>{title}</Text>
          {line ? (
            <Text size="subhead" tone="ink-2">
              {line}
            </Text>
          ) : null}
        </View>
        {action}
      </View>
      {children}
    </View>
  );
}
