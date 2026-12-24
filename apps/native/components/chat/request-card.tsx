import { useRequestEnd, type RequestKind } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Icon } from "@novogent/ui-native/components/icon";
import { Text } from "@novogent/ui-native/components/text";
import type { LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { AskFrame, Rise } from "@/components/for-you/ask-card";

/**
 * A Bot's request that a person answers on their own device (a secret, a code, settings), in the
 * permission card: `what` names it in the app's own words first, then the Bot's reason in its own.
 */
export function RequestFrame({
  botId,
  asker,
  label,
  what = [],
  reason,
  children,
}: {
  botId: string;
  asker: { name: string; hue: number; meta: string };
  label: string;
  what?: readonly string[];
  reason: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <Rise>
      <AskFrame
        label={label}
        face={<BotFace botId={botId} hue={asker.hue} size={40} state="waiting" />}
        name={asker.name}
        meta={asker.meta}
        kind="permission"
        text={label}
        detail={
          <>
            {what.map((line) => (
              <Text key={line} size="subhead">
                {line}
              </Text>
            ))}
            <Text size="subhead" tone="ink-2" selectable>
              {t("asks.request.says", { name: asker.name, reason })}
            </Text>
          </>
        }
      >
        {children}
      </AskFrame>
    </Rise>
  );
}

/**
 * The line in the chat that says how a request ended. It arrives once Hermes has stored the turn
 * that told the Bot, so a card that read its request earlier reads it again then.
 */
export function RequestEndLine({
  request,
  call,
  outcome,
  icon,
  dimmed,
  children,
}: {
  request: RequestKind;
  call: string;
  outcome: string;
  icon: LucideIcon;
  dimmed: boolean;
  children: ReactNode;
}) {
  useRequestEnd({ request, call, outcome });
  return (
    <View
      testID={`wake-${request}-${outcome}`}
      className={`flex-row items-center justify-center gap-2 ${dimmed ? "opacity-40" : ""}`}
    >
      <Icon icon={icon} size={14} tone="ink-2" />
      <Text size="footnote" tone="ink-2" className="shrink">
        {children}
      </Text>
    </View>
  );
}
