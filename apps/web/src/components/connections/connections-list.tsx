import type {
  BotConnection,
  CatalogConnection,
  ConnectionHealth,
} from "@novogent/api/schemas/connections";
import {
  CONNECTION_ROW_STATUS_KEYS,
  arrangeConnections,
  connectionName,
  connectionRowStatus,
  type ConnectionAttempt,
  type DescribedConnection,
} from "@novogent/core";
import { isSigningIn, useHostedApps } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Input } from "@novogent/ui/components/field";
import { Switch } from "@novogent/ui/components/switch";
import { Link } from "@tanstack/react-router";
import { Plus, Search } from "lucide-react";
import { useState, type ReactNode } from "react";

import { ListGroup } from "@/components/settings/list";

import { ConnectionMark } from "./connection-mark";
import { EverydayApps } from "./everyday-apps";

/** The Connections page's list: everyday apps, the Bot's connections with switches, the catalog. */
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
  const arranged = arrangeConnections(canChange ? catalog : [], own, query, i18n.language);
  const apps = useHostedApps(botId, query, canChange);
  const nothing =
    query.trim() !== "" &&
    !apps.loading &&
    apps.apps.length === 0 &&
    arranged.connected.length + arranged.everyday.length + arranged.developer.length === 0;

  return (
    <>
      <div className="relative">
        <Search
          className="pointer-events-none absolute start-4 top-1/2 size-4.5 -translate-y-1/2 text-ink-3"
          aria-hidden
        />
        <Input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label={t("connections.search")}
          placeholder={t("connections.search")}
          className="ps-11"
        />
      </div>

      {nothing ? (
        <p className="py-10 text-center text-subhead text-ink-2" role="status">
          {t("connections.noMatch", { query: query.trim() })}
        </p>
      ) : null}

      <EverydayApps botId={botId} apps={apps} />

      {query.trim() === "" || arranged.connected.length > 0 ? (
        <ListGroup
          title={t("connections.onBot", { name })}
          {...(canChange ? {} : { footer: t("botPage.notGiven.change") })}
        >
          {arranged.connected.length === 0 ? (
            <li className="px-4 py-5 text-subhead text-ink-2">
              {t("connections.noneOnBot", { name })}
            </li>
          ) : (
            arranged.connected.map((connection) => (
              <ConnectedRow
                key={connection.name}
                botId={botId}
                name={name}
                connection={connection}
                health={health[connection.name]}
                signingIn={isSigningIn(attempts[connection.name])}
                canChange={canChange}
                onToggle={(enabled) => onToggle(connection.name, enabled)}
              />
            ))
          )}
        </ListGroup>
      ) : null}

      <CatalogSection
        title={t("connections.everyday")}
        botId={botId}
        entries={arranged.everyday}
        attempts={attempts}
        onConnect={onConnect}
      />
      <CatalogSection
        title={t("connections.developer")}
        botId={botId}
        entries={arranged.developer}
        attempts={attempts}
        onConnect={onConnect}
        footer={
          canChange && query.trim() === "" ? (
            <li className="not-first:separator-t">
              <Link
                to="/bots/$botId/connections"
                params={{ botId }}
                search={{ add: "address" }}
                className="pressable flex min-h-13 items-center gap-3 px-4 py-3"
              >
                <span
                  aria-hidden
                  className="grid size-10 shrink-0 place-items-center rounded-md bg-fill-2 text-accent"
                >
                  <Plus className="size-5" />
                </span>
                <span className="flex-1 text-body font-medium">
                  {t("connections.address.open")}
                </span>
              </Link>
            </li>
          ) : null
        }
      />
    </>
  );
}

function ConnectedRow({
  botId,
  name,
  connection,
  health,
  signingIn,
  canChange,
  onToggle,
}: {
  botId: string;
  name: string;
  connection: BotConnection;
  health: ConnectionHealth | "checking" | undefined;
  signingIn: boolean;
  canChange: boolean;
  onToggle: (enabled: boolean) => void;
}) {
  const { t } = useTranslation();
  const status = connectionRowStatus(connection, health, signingIn);
  const attention = status === "signin" || status === "down" || status === "signing-in";
  return (
    <li className="flex min-h-15 items-center gap-1 pe-2 not-first:separator-t">
      <Link
        to="/bots/$botId/connections"
        params={{ botId }}
        search={{ connection: connection.name }}
        className="pressable flex min-w-0 flex-1 items-center gap-3 py-3 ps-4 focus-visible:-outline-offset-2"
      >
        <ConnectionMark name={connection.name} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-body font-medium">
            {connectionName(connection.name)}
          </span>
          <span
            className={`block truncate text-footnote ${attention ? "text-warning" : "text-ink-2"}`}
          >
            {t(CONNECTION_ROW_STATUS_KEYS[status])}
          </span>
        </span>
      </Link>
      {connection.managed || !canChange ? null : (
        <Switch
          checked={connection.enabled}
          onCheckedChange={onToggle}
          label={t("connections.switchLabel", { service: connectionName(connection.name), name })}
        />
      )}
    </li>
  );
}

function CatalogSection({
  title,
  botId,
  entries,
  attempts,
  onConnect,
  footer,
}: {
  title: string;
  botId: string;
  entries: DescribedConnection[];
  attempts: Record<string, ConnectionAttempt>;
  onConnect: (entry: CatalogConnection) => void;
  footer?: ReactNode;
}) {
  const { t } = useTranslation();
  if (entries.length === 0 && !footer) return null;
  return (
    <ListGroup title={title}>
      {entries.map((entry) => {
        const busy = isSigningIn(attempts[entry.name]);
        return (
          <li
            key={entry.name}
            className="flex min-h-15 items-center gap-2 pe-3 not-first:separator-t"
          >
            <Link
              to="/bots/$botId/connections"
              params={{ botId }}
              search={{ connection: entry.name }}
              className="pressable flex min-w-0 flex-1 items-center gap-3 py-3 ps-4 focus-visible:-outline-offset-2"
            >
              <ConnectionMark name={entry.name} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-body font-medium">
                  {connectionName(entry.name)}
                </span>
                <span className="line-clamp-2 text-footnote text-ink-2">{entry.description}</span>
              </span>
            </Link>
            <Button
              size="sm"
              disabled={busy}
              onClick={() => onConnect(entry)}
              aria-label={t("connections.connectService", { service: connectionName(entry.name) })}
            >
              {busy ? t("connections.connecting") : t("connections.connect")}
            </Button>
          </li>
        );
      })}
      {footer}
    </ListGroup>
  );
}
