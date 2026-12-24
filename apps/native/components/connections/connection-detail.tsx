import type { BotConnection, CatalogConnection } from "@novogent/api/schemas/connections";
import {
  CONNECTION_ROW_STATUS_KEYS,
  type ConnectionAttempt,
  connectionName,
  signInFailureKey,
} from "@novogent/core";
import {
  isSecureOrigin,
  isSigningIn,
  useAlsoFor,
  useConnectionCheck,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Card, ListGroup, Row } from "@novogent/ui-native/components/list";
import { Notice } from "@novogent/ui-native/components/states";
import { Switch } from "@novogent/ui-native/components/switch";
import { Text } from "@novogent/ui-native/components/text";
import { CircleCheck, Lock, TriangleAlert } from "lucide-react-native";
import { View } from "react-native";

import { go } from "@/lib/go";

import { ConnectionMark } from "./connection-mark";
import { ConnectionTools } from "./connection-tools";
import { useReturnOrigin, useSignInEnds, useSignInWindow } from "./sign-in-window";

const pageOf = (botId: string, connection: string) =>
  `/bots/${botId}/connections?connection=${encodeURIComponent(connection)}` as const;

interface OtherBot {
  id: string;
  name: string;
}

/** One connection on the Connections page: connect it, or manage it once the Bot has it. */
export function ConnectionDetail({
  botId,
  name,
  connection,
  entry,
  own,
  canChange,
  attempt,
  others,
  onConnect,
  onReopen,
  onCancel,
  onToggle,
  onRemove,
}: {
  botId: string;
  name: string;
  connection: string;
  entry: CatalogConnection | undefined;
  own: BotConnection | undefined;
  /** Whether the person connects services; without it the page shows and checks the connection. */
  canChange: boolean;
  attempt: ConnectionAttempt | undefined;
  others: OtherBot[];
  onConnect: (signIn: boolean) => void;
  onReopen: () => void;
  onCancel: () => void;
  onToggle: (enabled: boolean) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const label = connectionName(connection);
  const signIn = own ? own.signIn === "browser" : entry?.signIn === "browser";
  const description = entry ? t(`connections.about.${entry.name}`, { defaultValue: "" }) : "";
  const busy = isSigningIn(attempt);

  return (
    <>
      <View className="flex-row items-center gap-4 px-1">
        <ConnectionMark name={connection} size={64} />
        <View className="flex-1 gap-0.5">
          <Text size="title" accessibilityRole="header">
            {label}
          </Text>
          {description || own?.host ? (
            <Text size="subhead" tone="ink-2" selectable={!description}>
              {description || own?.host}
            </Text>
          ) : null}
        </View>
      </View>

      <AttemptNotice
        name={name}
        label={label}
        attempt={attempt}
        onReopen={onReopen}
        onCancel={onCancel}
      />

      {own ? (
        <Manage
          botId={botId}
          name={name}
          connection={own}
          canChange={canChange}
          entry={entry}
          signingIn={attempt?.phase === "signing-in" || attempt?.phase === "blocked"}
          others={others}
          onSignInAgain={() => onConnect(true)}
          onToggle={onToggle}
          onRemove={onRemove}
        />
      ) : !canChange ? (
        <Notice icon={Lock}>{t("botPage.notGiven.change")}</Notice>
      ) : entry ? (
        <>
          <Text size="subhead" tone="ink-2" className="px-1">
            {entry.signIn === "browser"
              ? t("connections.detail.signInNote", { service: label })
              : t("connections.detail.openNote", { service: label })}
          </Text>
          <Button
            testID="connection-connect"
            variant="primary"
            size="lg"
            busy={busy}
            onPress={() => onConnect(signIn)}
          >
            {busy
              ? t("connections.connecting")
              : t("connections.connectService", { service: label })}
          </Button>
        </>
      ) : null}
    </>
  );
}

function AttemptNotice({
  name,
  label,
  attempt,
  onReopen,
  onCancel,
}: {
  name: string;
  label: string;
  attempt: ConnectionAttempt | undefined;
  onReopen: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const secure = isSecureOrigin(useReturnOrigin());
  if (!attempt || attempt.phase === "adding") return null;
  if (attempt.phase === "connected")
    return (
      <View accessibilityLiveRegion="polite">
        <Notice icon={CircleCheck}>
          {t("connections.detail.connected", { service: label, name })}
        </Notice>
      </View>
    );
  if (attempt.phase === "failed")
    return (
      <Notice tone="danger" icon={TriangleAlert}>
        {t(signInFailureKey(attempt.reason, secure))}
      </Notice>
    );
  const blocked = attempt.phase === "blocked";
  return (
    <Card className="gap-3 p-4">
      <Text size="subhead" accessibilityLiveRegion="polite">
        {blocked
          ? t("connections.detail.blocked")
          : t("connections.detail.signingIn", { service: label })}
      </Text>
      <View className="flex-row flex-wrap gap-2">
        <Button testID="sign-in-open" variant="primary" onPress={onReopen}>
          {blocked ? t("connections.detail.openSignIn") : t("connections.detail.openAgain")}
        </Button>
        <Button testID="sign-in-cancel" onPress={onCancel}>
          {t("connections.detail.cancel")}
        </Button>
      </View>
    </Card>
  );
}

function Manage({
  botId,
  name,
  connection,
  canChange,
  entry,
  signingIn,
  others,
  onSignInAgain,
  onToggle,
  onRemove,
}: {
  botId: string;
  name: string;
  connection: BotConnection;
  canChange: boolean;
  entry: CatalogConnection | undefined;
  signingIn: boolean;
  others: OtherBot[];
  onSignInAgain: () => void;
  onToggle: (enabled: boolean) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const label = connectionName(connection.name);
  const { status, checking, check, said } = useConnectionCheck(botId, connection, signingIn);

  const tools = connection.enabled ? (
    <ConnectionTools botId={botId} name={name} connection={connection.name} canChange={canChange} />
  ) : null;

  if (connection.managed)
    return (
      <>
        <Notice icon={Lock}>{t("connections.detail.managed")}</Notice>
        {tools}
      </>
    );

  const switchLabel = t("connections.switchLabel", { service: label, name });
  return (
    <>
      <View className="gap-1.5">
        <ListGroup>
          <Row
            title={switchLabel}
            subtitle={t(CONNECTION_ROW_STATUS_KEYS[status])}
            trailing={
              <Switch
                testID="connection-switch"
                disabled={!canChange}
                checked={connection.enabled}
                onCheckedChange={onToggle}
                label={switchLabel}
              />
            }
          />
          <Row
            testID="connection-check"
            title={checking ? t("connections.detail.checking") : t("connections.detail.check")}
            disabled={checking || !connection.enabled}
            onPress={check}
          />
          {canChange && connection.signIn === "browser" ? (
            <Row
              title={t("connections.detail.signInAgain")}
              disabled={signingIn}
              onPress={onSignInAgain}
            />
          ) : null}
        </ListGroup>
        {said ? (
          <Text size="footnote" tone="ink-2" accessibilityLiveRegion="polite" className="px-1">
            {said}
          </Text>
        ) : null}
      </View>

      {tools}

      {canChange && others.length > 0 ? (
        <ListGroup
          title={t("connections.detail.alsoFor")}
          footer={t("connections.detail.alsoForNote")}
        >
          {others.map((other) => (
            <AlsoFor
              key={other.id}
              from={botId}
              bot={other}
              connection={connection.name}
              entry={entry}
            />
          ))}
        </ListGroup>
      ) : null}

      {canChange ? (
        <Button testID="connection-remove" variant="quietDanger" size="lg" onPress={onRemove}>
          {t("connections.detail.remove", { name })}
        </Button>
      ) : (
        <Text size="footnote" tone="ink-2" className="px-1">
          {t("botPage.notGiven.change")}
        </Text>
      )}
    </>
  );
}

/** One more Bot in "Also for": adds the connection there in a press; each Bot signs in on its own. */
function AlsoFor({
  from,
  bot,
  connection,
  entry,
}: {
  /** The Bot whose page this is, where the sign-in comes back to. */
  from: string;
  bot: OtherBot;
  connection: string;
  entry: CatalogConnection | undefined;
}) {
  const { t } = useTranslation();
  const { has, failed, busy, loading, add } = useAlsoFor({
    botId: bot.id,
    connection,
    entry,
    returnOrigin: useReturnOrigin(),
    openWindow: useSignInWindow(pageOf(from, connection)),
  });
  useSignInEnds(busy);
  return (
    <Row
      testID={`also-for-${bot.id}`}
      title={bot.name}
      subtitle={failed ? t("connections.card.failed") : undefined}
      subtitleTone="danger"
      detail={has ? t("connections.detail.added", { name: bot.name }) : undefined}
      trailing={
        has ? null : (
          <Button
            size="sm"
            busy={busy}
            disabled={entry !== undefined && loading}
            onPress={entry ? add : () => go(pageOf(bot.id, connection))}
          >
            {busy ? t("connections.connecting") : t("connections.detail.addTo", { name: bot.name })}
          </Button>
        )
      }
    />
  );
}
