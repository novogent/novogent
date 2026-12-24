import type { ConnectionOperation, ConnectionTarget } from "@novogent/api/schemas/connections";
import { writtenOut } from "@novogent/api/schemas/written-out";
import { type ConnectionRowNeed, rowNeed } from "@novogent/core";
import { isSecureOrigin, useConnectionCard } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Card } from "@novogent/ui-native/components/list";
import { Text } from "@novogent/ui-native/components/text";
import { useState } from "react";
import { View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { openLink } from "@/lib/browser";
import { go } from "@/lib/go";
import { useSession } from "@/lib/session";

import { ConnectionMark } from "./connection-mark";
import { SecretField, TextField } from "./fields";
import { useReturnOrigin } from "./sign-in-window";

export interface ConnectCardProps {
  botId: string;
  /** The Bot's name, for the card's title. */
  name: string;
  hue?: number;
  /**
   * The latest frame the chat holds for this operation (`connection.request` or a later
   * `connection.update`), already in the API's shape. The card fetches the current state itself
   * after it answers, and keeps whichever frame has the higher `seq`.
   */
  operation: ConnectionOperation;
}

const openConnection = (botId: string, connection: string) =>
  go(`/bots/${botId}/connections?connection=${encodeURIComponent(connection)}`);

/**
 * The card a Bot's chat shows when the Bot asks to add connections on a turn: one row per
 * connection, each with what it needs (a sign-in, values typed here, an OK), and Not now / Done.
 * Values typed here go to the Bot's settings through Hermes, never into the chat.
 */
export function ConnectCard({ botId, name, hue, operation: frame }: ConnectCardProps) {
  const { t } = useTranslation();
  const card = useConnectionCard(botId, name, frame);
  const { operation, title } = card;

  if (card.receipt !== null)
    return (
      <Card className="px-4 py-3">
        <Text size="subhead" tone="ink-2" accessibilityLiveRegion="polite">
          {card.receipt}
        </Text>
      </Card>
    );

  return (
    <Card className="gap-3 p-4">
      <View className="flex-row items-center gap-3">
        <BotFace botId={botId} hue={hue} size={28} state="waiting" />
        <Text size="subhead" strong accessibilityRole="header" className="flex-1">
          {title}
        </Text>
      </View>
      <View className="gap-2">
        {operation.targets.map((target) => (
          <TargetRow
            key={target.name}
            botId={botId}
            name={name}
            target={target}
            // Hermes's own return address is the server's machine, which a phone never is.
            need={rowNeed(target, false)}
            sending={card.sending}
            onAnswer={(approved, values) => card.answer(target.name, approved, values)}
          />
        ))}
        {operation.suggested.map((connection) => (
          <View
            key={connection}
            className="min-h-13 flex-row items-center gap-3 rounded-lg bg-fill-1 px-3 py-2"
          >
            <ConnectionMark name={connection} />
            <Text strong className="flex-1">
              {connection}
            </Text>
            <Button size="sm" onPress={() => openConnection(botId, connection)}>
              {t("connections.connect")}
            </Button>
          </View>
        ))}
      </View>
      {operation.targets.some((target) => target.kind === "partner") ? (
        <Text size="footnote" tone="ink-2">
          {t("connections.card.partner")}
        </Text>
      ) : null}
      {card.failed ? (
        <Text size="footnote" tone="danger" accessibilityRole="alert">
          {t("connections.card.sendFailed")}
        </Text>
      ) : null}
      <View className="gap-2">
        <Button
          testID="connect-card-finish"
          variant="primary"
          disabled={card.holding}
          onPress={card.finish}
        >
          {card.sending
            ? t("connections.card.sending")
            : card.connecting
              ? t("connections.card.connecting")
              : t("connections.card.finish")}
        </Button>
        <Button testID="connect-card-not-now" disabled={card.holding} onPress={card.notNow}>
          {t("connections.card.notNow")}
        </Button>
      </View>
    </Card>
  );
}

function TargetRow({
  botId,
  name,
  target,
  need,
  sending,
  onAnswer,
}: {
  botId: string;
  name: string;
  target: ConnectionTarget;
  need: ConnectionRowNeed;
  sending: boolean;
  onAnswer: (approved: boolean, values?: Record<string, string>) => void;
}) {
  const { t } = useTranslation();
  const { workspace } = useSession();
  const secure = isSecureOrigin(useReturnOrigin());
  const [values, setValues] = useState<Record<string, string>>({});
  const missing = target.fields.some((field) => field.required && !values[field.key]?.trim());
  const state: Partial<Record<ConnectionRowNeed, string>> = {
    done: t("connections.card.done"),
    skipped: t("connections.card.skipped"),
    failed: t("connections.card.failed"),
    waiting: t("connections.card.waiting"),
  };
  // What the connection contacts or runs is what the person approves; the Bot picks only the title.
  const address = target.kind === "connection" && !state[need] ? target.description : "";
  const { signInUrl } = target;
  const line = state[need] ?? (address ? null : target.description || null);

  return (
    <View className="gap-2 rounded-lg bg-fill-1 px-3 py-2">
      <View className="min-h-11 flex-row items-center gap-3">
        <ConnectionMark name={target.name} />
        <View className="flex-1">
          <Text strong>{target.title}</Text>
          {line ? (
            <Text size="footnote" tone={need === "failed" ? "danger" : "ink-2"}>
              {line}
            </Text>
          ) : null}
        </View>
      </View>
      {address ? (
        <Text
          testID="connection-address"
          selectable
          size="footnote"
          tone="ink-2"
          style={{ writingDirection: "ltr" }}
        >
          {writtenOut(address)}
        </Text>
      ) : null}
      {need === "sign-in" && signInUrl ? (
        <View className="items-end">
          <Button
            size="sm"
            variant="primary"
            onPress={() => void openLink(signInUrl, workspace.origin)}
          >
            {t("connections.card.signIn")}
          </Button>
        </View>
      ) : need === "connections-page" ? (
        <View className="items-end">
          <Button size="sm" onPress={() => openConnection(botId, target.name)}>
            {t("connections.card.connectionsPage")}
          </Button>
        </View>
      ) : need === "approve" ? (
        <View className="flex-row flex-wrap justify-end gap-2">
          <Button size="sm" disabled={sending} onPress={() => onAnswer(false)}>
            {t("connections.card.skip")}
          </Button>
          <Button size="sm" variant="primary" disabled={sending} onPress={() => onAnswer(true)}>
            {t("connections.card.approve")}
          </Button>
        </View>
      ) : need === "values" ? (
        <View className="gap-3 pt-1 pb-1">
          {target.fields.map((field) => {
            const props = {
              id: `connect-${target.name}-${field.key}`,
              label: field.prompt,
              value: values[field.key] ?? "",
              onChange: (value: string) => setValues((all) => ({ ...all, [field.key]: value })),
              maxLength: 8192,
            };
            return field.secret ? (
              <SecretField key={field.key} {...props} />
            ) : (
              <TextField key={field.key} {...props} autoComplete="off" />
            );
          })}
          <Text size="footnote" tone="ink-2">
            {t("connections.card.valuesNote", { name })}
          </Text>
          <View className="flex-row flex-wrap justify-end gap-2">
            <Button disabled={sending} onPress={() => onAnswer(false)}>
              {t("connections.card.skip")}
            </Button>
            <Button
              variant="primary"
              disabled={missing || sending}
              onPress={() =>
                onAnswer(
                  true,
                  Object.fromEntries(
                    Object.entries(values)
                      .map(([key, value]) => [key, value.trim()] as const)
                      .filter(([, value]) => value !== ""),
                  ),
                )
              }
            >
              {t("connections.card.approve")}
            </Button>
          </View>
        </View>
      ) : null}
      {need === "connections-page" && !secure ? (
        <Text size="footnote" tone="ink-2">
          {t("connections.insecure")}
        </Text>
      ) : null}
    </View>
  );
}
