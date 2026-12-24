import type {
  BotConnection,
  CatalogConnection,
  ConnectionHealth,
} from "@novogent/api/schemas/connections";
import {
  arrangeConnections,
  CONNECTION_ROW_STATUS_KEYS,
  type ConnectionAttempt,
  connectionName,
  connectionRowStatus,
  type DescribedConnection,
} from "@novogent/core";
import { isSigningIn } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { SearchField } from "@novogent/ui-native/components/search-field";
import { Switch } from "@novogent/ui-native/components/switch";
import { Text } from "@novogent/ui-native/components/text";
import { Plus } from "lucide-react-native";
import { useState } from "react";

import { go } from "@/lib/go";

import { ConnectionMark } from "./connection-mark";

/** The Connections page's list: the Bot's connections with their switches, then the catalog. */
export function ConnectionsList({
  botId,
  name,
  catalog,
  own,
  canChange,
  health,
  attempts,
  onToggle,
  onConnect,
}: {
  botId: string;
  name: string;
  catalog: DescribedConnection[];
  own: BotConnection[];
  /** Whether the person connects services; without it the list only shows what the Bot has. */
  canChange: boolean;
  health: Record<string, ConnectionHealth | "checking" | undefined>;
  attempts: Record<string, ConnectionAttempt>;
  onToggle: (connection: string, enabled: boolean) => void;
  onConnect: (entry: CatalogConnection) => void;
}) {
  const { t, i18n } = useTranslation();
  const [query, setQuery] = useState("");
  const searching = query.trim() !== "";
  const arranged = arrangeConnections(canChange ? catalog : [], own, query, i18n.language);
  const nothing =
    searching &&
    arranged.connected.length + arranged.everyday.length + arranged.developer.length === 0;
  const open = (connection: string) =>
    go(`/bots/${botId}/connections?connection=${encodeURIComponent(connection)}`);

  const offered = (entry: DescribedConnection) => {
    const busy = isSigningIn(attempts[entry.name]);
    const service = connectionName(entry.name);
    return (
      <Row
        key={entry.name}
        testID={`connection-${entry.name}`}
        leading={<ConnectionMark name={entry.name} />}
        title={service}
        subtitle={entry.description || undefined}
        onPress={() => open(entry.name)}
        beside={
          <Button
            size="sm"
            busy={busy}
            onPress={() => onConnect(entry)}
            accessibilityLabel={t("connections.connectService", { service })}
          >
            {busy ? t("connections.connecting") : t("connections.connect")}
          </Button>
        }
      />
    );
  };

  return (
    <>
      <SearchField
        testID="connections-search"
        surface="ground"
        label={t("connections.search")}
        value={query}
        onChange={setQuery}
      />

      {nothing ? (
        <Text
          size="subhead"
          tone="ink-2"
          accessibilityLiveRegion="polite"
          className="py-10 text-center"
        >
          {t("connections.noMatch", { query: query.trim() })}
        </Text>
      ) : null}

      {!searching || arranged.connected.length > 0 ? (
        <ListGroup
          title={t("connections.onBot", { name })}
          footer={canChange ? undefined : t("botPage.notGiven.change")}
        >
          {arranged.connected.length === 0 ? (
            <Text size="subhead" tone="ink-2" className="px-4 py-4">
              {t("connections.noneOnBot", { name })}
            </Text>
          ) : (
            arranged.connected.map((connection) => {
              const status = connectionRowStatus(
                connection,
                health[connection.name],
                isSigningIn(attempts[connection.name]),
              );
              const service = connectionName(connection.name);
              return (
                <Row
                  key={connection.name}
                  testID={`connection-${connection.name}`}
                  leading={<ConnectionMark name={connection.name} />}
                  title={service}
                  subtitle={t(CONNECTION_ROW_STATUS_KEYS[status])}
                  subtitleTone={
                    status === "signin" || status === "down" || status === "signing-in"
                      ? "warning"
                      : "ink-2"
                  }
                  onPress={() => open(connection.name)}
                  beside={
                    connection.managed || !canChange ? undefined : (
                      <Switch
                        checked={connection.enabled}
                        onCheckedChange={(enabled) => onToggle(connection.name, enabled)}
                        label={t("connections.switchLabel", { service, name })}
                      />
                    )
                  }
                />
              );
            })
          )}
        </ListGroup>
      ) : null}

      {arranged.everyday.length > 0 ? (
        <ListGroup title={t("connections.everyday")}>{arranged.everyday.map(offered)}</ListGroup>
      ) : null}
      {arranged.developer.length > 0 || (canChange && !searching) ? (
        <ListGroup title={t("connections.developer")}>
          {arranged.developer.map(offered)}
          {canChange && !searching ? (
            <Row
              testID="connection-by-address"
              leading={<Tile icon={Plus} />}
              title={t("connections.address.open")}
              opens
              onPress={() => go(`/bots/${botId}/connections?add=address`)}
            />
          ) : null}
        </ListGroup>
      ) : null}
    </>
  );
}
