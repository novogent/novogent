import type { AskFirstState, ChatInfo } from "@novogent/api/schemas/chat";
import { fullness, prettyModel } from "@novogent/core";
import { useFormat } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Text } from "@novogent/ui-native/components/text";
import { MessageSquarePlus } from "lucide-react-native";
import type { ReactNode } from "react";
import { View } from "react-native";

import { useShell } from "@/components/shell/shell-context";

import { FullnessBar, SummarizeNow } from "./context-meter";

/**
 * What the chat runs on and how full it is, with its cost when the model's service reports it and
 * the prompt cache that makes the next message cheaper while it is warm, and a way to summarize the
 * earlier messages now or go on in a new topic instead of waiting for the chat to fill up.
 */
export function ChatInfoList({
  botId,
  topic,
  busy,
  name,
  info,
  askFirst,
  onChangeModel,
  onNewTopic,
}: {
  botId: string;
  /** The open topic; the Bot Chat when null. */
  topic: string | null;
  busy: boolean;
  name: string;
  info: ChatInfo;
  askFirst: AskFirstState | null;
  /** Absent for a person who does not manage the Bot. */
  onChangeModel?: (() => void) | undefined;
  /** Absent for a person with no chat of their own with the Bot. */
  onNewTopic?: (() => void) | undefined;
}) {
  const { t, i18n } = useTranslation();
  const full = fullness(info);
  const compact = new Intl.NumberFormat(i18n.language, { notation: "compact" });
  return (
    <View className="gap-1 px-4 pb-4">
      <InfoRow
        label={t("chat.info.model")}
        action={
          onChangeModel ? (
            <Button testID="change-model" variant="quiet" size="sm" onPress={onChangeModel}>
              {t("chat.info.change")}
            </Button>
          ) : null
        }
      >
        <Text>{info.model ? prettyModel(info.model) : t("chat.info.unknown")}</Text>
      </InfoRow>
      <InfoRow label={t("chat.info.thinking")}>
        <Text>{t(`chat.thinking.${info.thinking ?? "auto"}`)}</Text>
      </InfoRow>
      <InfoRow label={t("chat.info.full")}>
        {full === null ? (
          <Text>{t("chat.info.unknown")}</Text>
        ) : (
          <View className="gap-2">
            <Text>{t("chat.info.fullValue", { percent: full })}</Text>
            <FullnessBar full={full} label={t("chat.info.full")} />
            {info.contextUsed !== undefined && info.contextMax ? (
              <Text size="footnote" tone="ink-2" className="tabular-nums">
                {t("chat.context.tokens", {
                  used: compact.format(info.contextUsed),
                  max: compact.format(info.contextMax),
                })}
              </Text>
            ) : null}
            <Text size="footnote" tone="ink-2">
              {t("chat.info.fullHint", { name })}
            </Text>
          </View>
        )}
        <View className="mt-2 flex-row flex-wrap items-start gap-2">
          <SummarizeNow botId={botId} topic={topic} busy={busy} name={name} />
          {onNewTopic ? (
            <Button variant="quiet" icon={MessageSquarePlus} onPress={onNewTopic}>
              {t("topics.new")}
            </Button>
          ) : null}
        </View>
      </InfoRow>
      <InfoRow label={t("chat.info.cost")}>
        {info.costIncluded ? (
          <Hinted hint={t("chat.info.costIncludedHint")}>{t("chat.info.costIncluded")}</Hinted>
        ) : (
          <Text>
            {info.costUsd === undefined
              ? t("chat.info.costUnknown")
              : new Intl.NumberFormat(i18n.language, {
                  style: "currency",
                  currency: "USD",
                  maximumFractionDigits: 4,
                }).format(info.costUsd)}
          </Text>
        )}
      </InfoRow>
      <CacheRow info={info} />
      <InfoRow label={t("chat.info.speed")}>
        <Text>
          {info.tokensPerSecond !== undefined && info.tokensPerSecond > 0
            ? t("chat.info.speedValue", {
                value: new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 }).format(
                  info.tokensPerSecond,
                ),
              })
            : t("chat.info.speedUnknown")}
        </Text>
      </InfoRow>
      <InfoRow label={t("chat.info.askFirst")}>
        <Text>
          {askFirst === "on"
            ? t("chat.info.yes")
            : askFirst === "off"
              ? t("chat.info.no")
              : askFirst === "everywhere-off"
                ? t("chat.info.noEverywhere")
                : t("chat.info.unknown")}
        </Text>
      </InfoRow>
    </View>
  );
}

/** Whether the cached prompt is warm and until when, and how much of the prompt came from it. */
function CacheRow({ info }: { info: ChatInfo }) {
  const { t } = useTranslation();
  const format = useFormat();
  const { now } = useShell().roster;
  const until = info.cacheWarmUntil;
  return (
    <InfoRow label={t("chat.info.cache")}>
      {until === undefined ? (
        info.cacheHitPercent === undefined ? (
          <Text>{t("chat.info.unknown")}</Text>
        ) : null
      ) : until > now ? (
        <Hinted hint={t("chat.info.cacheWarmHint")}>
          {t("chat.info.cacheWarm", { time: format.time(new Date(until)) })}
        </Hinted>
      ) : (
        <Hinted hint={t("chat.info.cacheColdHint")}>{t("chat.info.cacheCold")}</Hinted>
      )}
      {info.cacheHitPercent === undefined ? null : (
        <Text
          size={until === undefined ? "body" : "footnote"}
          tone={until === undefined ? "ink" : "ink-2"}
        >
          {t("chat.info.cacheHit", { percent: format.percent(info.cacheHitPercent / 100) })}
        </Text>
      )}
    </InfoRow>
  );
}

/** A value with the line under it that says what it means. */
function Hinted({ hint, children }: { hint: string; children: string }) {
  return (
    <View className="gap-0.5">
      <Text>{children}</Text>
      <Text size="footnote" tone="ink-2">
        {hint}
      </Text>
    </View>
  );
}

function InfoRow({
  label,
  action,
  children,
}: {
  label: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <View className="flex-row items-center gap-3 rounded-xl bg-fill-1 px-4 py-3">
      <View className="flex-1 gap-0.5">
        <Text size="footnote" tone="ink-2">
          {label}
        </Text>
        {children}
      </View>
      {action}
    </View>
  );
}
