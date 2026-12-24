import type { TurnFailure } from "@novogent/api/schemas/turn-failure";
import { type Aside, type BudgetStopper, hasFormatting } from "@novogent/core";
import { useApi, useFailedWords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { Notice } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import {
  CircleAlert,
  Layers,
  MessageCircleQuestion,
  Square,
  SquareTerminal,
  WifiOff,
  X,
} from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { ActivityIndicator, View } from "react-native";

import { go } from "@/lib/go";

import { Markdown, MONO } from "./markdown";

/**
 * The Bot is stopped by a budget or by the share of its subscription kept back: it takes no new
 * messages until a person raises the budget or lets it work again, both on the Budget screen.
 */
export function BudgetNote({ by, name }: { by: BudgetStopper; name: string }) {
  const { t } = useTranslation();
  return (
    <Notice
      tone="danger"
      icon={CircleAlert}
      action={
        <Button size="sm" onPress={() => go("/company/budget")}>
          {t("chat.budgetOpen")}
        </Button>
      }
    >
      {by === "company"
        ? t("chat.budgetStoppedCompany", { name })
        : by === "team"
          ? t("chat.budgetStoppedTeam", { name })
          : by === "plan"
            ? t("chat.planStopped", { name })
            : t("chat.budgetStopped", { name })}
    </Notice>
  );
}

/** A failure that belongs in the thread: what happened and, when it can help, Try again. */
export function ErrorNote({
  text,
  detail,
  onRetry,
}: {
  text: string;
  detail?: string;
  onRetry?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Notice
      tone="danger"
      icon={CircleAlert}
      action={
        onRetry ? (
          <Button size="sm" onPress={onRetry}>
            {t("chat.tryAgain")}
          </Button>
        ) : undefined
      }
    >
      {detail ? `${text}\n${detail}` : text}
    </Notice>
  );
}

/** A quiet centred line in the thread, such as "Stopped". */
export function QuietNote({ children }: { children: ReactNode }) {
  return (
    <Text size="footnote" tone="ink-2" className="max-w-96 self-center text-center">
      {children}
    </Text>
  );
}

/** An earlier reply that failed, where it stopped. */
export function FailedLine({ name, failure }: { name: string; failure: TurnFailure | undefined }) {
  return <QuietNote>{useFailedWords(name, failure)}</QuietNote>;
}

/** Where the person stopped a reply that had said nothing yet. */
export function StoppedLine() {
  const { t } = useTranslation();
  return <QuietNote>{t("chat.stopped")}</QuietNote>;
}

const ASIDE_ICONS = {
  btw: MessageCircleQuestion,
  command: SquareTerminal,
  background: Layers,
} as const;

/**
 * The answer to a side question, what a command printed, or a request the Bot does in the
 * background: running, its result, or why it did not finish, with its session to open once done.
 */
export function AsideCard({
  aside,
  botId,
  onDismiss,
}: {
  aside: Aside;
  botId: string;
  onDismiss: () => void;
}) {
  const { t } = useTranslation();
  const quoted = aside.question !== undefined && hasFormatting(aside.question);
  return (
    <View testID={`aside-${aside.kind}`} className="gap-2 rounded-xl bg-fill-1 p-4">
      <View className="flex-row items-start gap-2">
        <Icon icon={ASIDE_ICONS[aside.kind]} size={16} />
        <Text size="footnote" tone="ink-2" className="flex-1">
          <Text size="footnote" strong>
            {t(`chat.aside.${aside.kind}`)}
          </Text>
          {aside.question && !quoted ? ` · ${aside.question}` : ""}
        </Text>
        <View className="-m-3">
          <IconButton icon={X} label={t("chat.aside.dismiss")} onPress={onDismiss} />
        </View>
      </View>
      {quoted ? (
        <View className="opacity-80">
          <Markdown text={aside.question ?? ""} />
        </View>
      ) : null}
      {aside.text === undefined ? (
        <Text size="subhead" tone="ink-2" accessibilityLiveRegion="polite">
          {t(aside.kind === "background" ? "chat.aside.working" : "chat.aside.waiting")}
        </Text>
      ) : aside.failed ? (
        <Text size="subhead" accessibilityRole="alert" accessibilityLiveRegion="polite">
          <Text size="subhead" tone="danger" strong>
            {t("chat.aside.failed")}
          </Text>
          {aside.text ? ` · ${aside.text}` : ""}
        </Text>
      ) : aside.kind === "command" ? (
        <Text size="footnote" style={MONO} selectable>
          {aside.text}
        </Text>
      ) : (
        <Markdown text={aside.text} />
      )}
      {aside.kind === "background" && aside.text !== undefined ? (
        <View className="self-start">
          <Button
            size="sm"
            onPress={() => go(`/bots/${botId}?topic=${encodeURIComponent(aside.id)}`)}
          >
            {t("chat.aside.open")}
          </Button>
        </View>
      ) : null}
    </View>
  );
}

/** "Still running a command", with Stop for each, while a turn left commands running. */
export function RunningCommands({
  processes,
  onStop,
}: {
  processes: { id: string; command: string | null }[];
  onStop: (id: string) => Promise<void>;
}) {
  const { t } = useTranslation();
  const { tell } = useApi();
  const [stopping, setStopping] = useState<string | null>(null);
  if (processes.length === 0) return null;
  return (
    <View className="gap-1 rounded-xl bg-fill-1 px-3 py-2">
      <View className="flex-row items-center gap-2 px-1">
        <ActivityIndicator size="small" />
        <Text size="footnote" tone="ink-2" accessibilityLiveRegion="polite" className="flex-1">
          {t("chat.processes.running", { count: processes.length })}
        </Text>
      </View>
      {processes.map(({ id, command }) => (
        <View key={id} className="min-h-11 flex-row items-center gap-2">
          <Text size="caption" tone="ink-2" style={MONO} numberOfLines={1} className="flex-1 px-1">
            {command ?? id}
          </Text>
          <Button
            variant="quiet"
            size="sm"
            icon={Square}
            disabled={stopping === id}
            accessibilityLabel={t("chat.processes.stopLabel", { command: command ?? id })}
            onPress={() => {
              setStopping(id);
              onStop(id)
                .catch(() => tell({ tone: "error", text: t("chat.processes.stopFailed") }))
                .finally(() => setStopping(null));
            }}
          >
            {t("chat.processes.stop")}
          </Button>
        </View>
      ))}
    </View>
  );
}

/** Above the composer while the chat cannot hear from the server. */
export function ConnectionLine({ online }: { online: boolean }) {
  const { t } = useTranslation();
  return (
    <View className="flex-row items-center justify-center gap-2">
      {online ? <ActivityIndicator size="small" /> : <Icon icon={WifiOff} size={14} tone="ink-2" />}
      <Text size="footnote" tone="ink-2" accessibilityLiveRegion="polite" className="shrink">
        {t(online ? "chat.connectionLost" : "chat.offline")}
      </Text>
    </View>
  );
}
