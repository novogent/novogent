import type { MessagingOverview } from "@novogent/api/schemas/messaging";
import { useMessagingGateway } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { Text } from "@novogent/ui-native/components/text";
import { type LucideIcon, Power, RotateCw } from "lucide-react-native";
import type { ReactNode } from "react";
import { View } from "react-native";

import { InlineConfirm } from "./confirm";

/**
 * Hermes's messaging is off, so nothing answers on Telegram or WhatsApp. The superadmin can turn
 * it on (one question first, since it starts a process for every Bot); anyone else is told who can.
 */
export function GatewayNotice({
  botId,
  name,
  overview,
}: {
  botId: string;
  name: string;
  overview: MessagingOverview;
}) {
  const { t } = useTranslation();
  const { start } = useMessagingGateway(botId);
  if (overview.gateway === "running") return null;
  return (
    <TitledNotice
      icon={Power}
      title={t("messaging.gateway.title", { name })}
      body={
        overview.canManage
          ? t("messaging.gateway.body")
          : `${t("messaging.gateway.body")} ${t("messaging.gateway.askOwner")}`
      }
    >
      {overview.canManage ? (
        <InlineConfirm
          tone="bot"
          trigger={(open) => (
            <Start>
              <Button testID="gateway-start" onPress={open}>
                {t("messaging.gateway.turnOn")}
              </Button>
            </Start>
          )}
          title={t("messaging.gateway.confirmTitle")}
          body={t("messaging.gateway.confirmBody")}
          confirm={t("messaging.gateway.turnOn")}
          working={t("messaging.gateway.working")}
          failed={t("messaging.gateway.failed")}
          onConfirm={start}
        />
      ) : null}
    </TitledNotice>
  );
}

/** A channel was saved, but the running messaging has not picked it up; a restart finishes it. */
export function RestartNotice({ botId, overview }: { botId: string; overview: MessagingOverview }) {
  const { t } = useTranslation();
  const { reread } = useMessagingGateway(botId);
  if (!overview.restartNeeded || !overview.canManage) return null;
  return (
    <TitledNotice
      icon={RotateCw}
      title={t("messaging.restart.title")}
      body={t("messaging.restart.body")}
    >
      <RestartMessaging botId={botId} onRestarted={reread} />
    </TitledNotice>
  );
}

/**
 * Restarts Hermes's messaging after one confirmation, which says that Bots in the middle of
 * something on Telegram or WhatsApp stop. The superadmin only, as the procedure is.
 */
export function RestartMessaging({
  botId,
  onRestarted,
}: {
  botId: string;
  onRestarted: () => Promise<unknown>;
}) {
  const { t } = useTranslation();
  const { restart } = useMessagingGateway(botId);
  return (
    <InlineConfirm
      trigger={(open) => (
        <Start>
          <Button testID="messaging-restart" onPress={open}>
            {t("messaging.restart.action")}
          </Button>
        </Start>
      )}
      title={t("messaging.restart.confirmTitle")}
      body={t("messaging.restart.confirmBody")}
      confirm={t("messaging.restart.action")}
      working={t("messaging.restart.working")}
      failed={t("messaging.restart.failed")}
      onConfirm={async () => {
        await restart();
        await onRestarted();
      }}
    />
  );
}

/** Keeps a button as wide as its words at the start of its column. */
const Start = ({ children }: { children: ReactNode }) => (
  <View className="items-start">{children}</View>
);

function TitledNotice({
  icon,
  title,
  body,
  children,
}: {
  icon: LucideIcon;
  title: string;
  body: string;
  children: ReactNode;
}) {
  return (
    <View className="gap-3 rounded-2xl bg-warning-soft p-4">
      <View className="flex-row items-start gap-3">
        <Icon icon={icon} tone="warning" />
        <View className="flex-1 gap-0.5">
          <Text size="subhead" strong accessibilityLiveRegion="polite">
            {title}
          </Text>
          <Text size="footnote" tone="ink-2">
            {body}
          </Text>
        </View>
      </View>
      {children}
    </View>
  );
}
