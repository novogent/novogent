import { type AccessRequestsState, platformName, type ShownRequest } from "@novogent/core";
import { useAccessAnswer } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { Text } from "@novogent/ui-native/components/text";
import { Check, X } from "lucide-react-native";
import type { ReactNode } from "react";
import { View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { useBotOf } from "@/components/connections/bot-subpage";
import { AskDone, AskFrame, Rise } from "@/components/for-you/ask-card";
import { PlatformBadge } from "@/components/messaging/glyph";
import { useMessagingWords } from "@/components/messaging/parts";
import { useRosterWords } from "@/components/roster/words";

/** The Bot a person asks to message, with the badge of the app they wrote from. */
export function RequestFace({ request, size }: { request: ShownRequest; size: 28 | 32 | 40 }) {
  const { hue } = useBotOf(request.botId);
  return (
    <View>
      <BotFace
        botId={request.botId}
        hue={hue}
        size={size}
        state={request.allowed ? "done" : "waiting"}
      />
      <View className="absolute -start-1 -bottom-0.5">
        <PlatformBadge platform={request.platform} size={size === 40 ? 17 : 15} />
      </View>
    </View>
  );
}

/**
 * "Sam wants to message Ada": Allow lets them in with one press and the card turns into a quiet
 * receipt with Undo before it goes; Not now puts it aside for everyone (Hermes has no way to turn
 * one request down, so it runs out on its own within the hour). Roomy, it is the permission card
 * of For you, the Hub and the Bot's messaging page; compact, a row of the people list.
 */
export function RequestCard({
  request,
  access,
  density,
}: {
  request: ShownRequest;
  access: Pick<AccessRequestsState, "allow" | "notNow" | "undo">;
  density: "roomy" | "compact";
}) {
  const { t } = useTranslation();
  const time = useRosterWords().time;
  const { bot, person, values, busy, allow, undo } = useRequestAnswer(request, access);
  const undoButton = (
    <Button
      testID="take-back"
      size={density === "roomy" ? "md" : "sm"}
      busy={busy}
      onPress={() => void undo()}
    >
      {t("asks.done.undo")}
    </Button>
  );

  if (density === "compact")
    return <CompactRequest {...{ request, access, busy, allow, undo: undoButton }} />;

  if (request.allowed)
    return (
      <Rise>
        <AskDone
          botId={request.botId}
          hue={bot.hue}
          title={t("messaging.request.youAllowed")}
          line={t("messaging.request.allowed", values)}
          action={undoButton}
        />
      </Rise>
    );

  return (
    <View testID={`request-${request.requestId}`}>
      <AskFrame
        label={t("messaging.request.label", values)}
        face={<RequestFace request={request} size={40} />}
        name={person}
        meta={[values.platform, time(request.at, Date.now())].join(" · ")}
        kind="permission"
        text={t("messaging.request.wants", values)}
        detail={t("messaging.request.effect", values)}
        actions={
          <>
            <Button testID="allow" variant="primary" busy={busy} onPress={() => void allow()}>
              {t("messaging.request.allow")}
            </Button>
            <Button testID="not-now" onPress={() => access.notNow(request)}>
              {t("messaging.request.notNow")}
            </Button>
          </>
        }
      />
    </View>
  );
}

/** Who asks and the answers to one request, with the Bot it is about. */
export function useRequestAnswer(
  request: ShownRequest,
  access: Pick<AccessRequestsState, "allow" | "undo">,
) {
  const bot = useBotOf(request.botId);
  const person = useMessagingWords().person(request);
  return { bot, person, ...useAccessAnswer(request, access, { person, name: bot.name }) };
}

/** A request as a row of the people list: the face, who asks, Allow and a cross for Not now. */
function CompactRequest({
  request,
  access,
  busy,
  allow,
  undo,
}: {
  request: ShownRequest;
  access: Pick<AccessRequestsState, "notNow">;
  busy: boolean;
  allow: () => Promise<void>;
  undo: ReactNode;
}) {
  const { t } = useTranslation();
  const person = useMessagingWords().person(request);
  const { name } = useBotOf(request.botId);
  const values = { person, name, platform: platformName(request.platform) };
  return (
    <View
      testID={`request-${request.requestId}`}
      className={`min-h-14 flex-row flex-wrap items-center gap-2.5 rounded-2xl p-2.5 ${
        request.allowed ? "bg-success-soft" : "bg-elevated shadow-card"
      }`}
    >
      <RequestFace request={request} size={28} />
      {request.allowed ? (
        <>
          <View
            accessible
            accessibilityLiveRegion="polite"
            className="min-w-32 flex-1 flex-row items-center gap-1.5"
          >
            <Icon icon={Check} size={16} tone="success" />
            <Text size="footnote" strong className="flex-1">
              {t("messaging.request.allowed", values)}
            </Text>
          </View>
          {undo}
        </>
      ) : (
        <>
          <View accessible className="min-w-32 flex-1">
            <Text size="footnote" strong>
              {person}
            </Text>
            <Text size="caption" tone="ink-2">
              {t("messaging.request.asking", { name })}
            </Text>
            <Text size="caption" tone="ink-2">
              {t("messaging.request.effect", values)}
            </Text>
          </View>
          <Button
            testID="allow"
            size="sm"
            variant="primary"
            busy={busy}
            onPress={() => void allow()}
          >
            {t("messaging.request.allow")}
          </Button>
          <IconButton
            testID="not-now"
            icon={X}
            label={t("messaging.request.notNow")}
            onPress={() => access.notNow(request)}
          />
        </>
      )}
    </View>
  );
}
