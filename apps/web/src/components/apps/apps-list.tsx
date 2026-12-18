import type { AppHealth, BotApp, CatalogApp } from "@novogent/api/schemas/apps";
import {
  APP_ROW_STATUS_KEYS,
  appName,
  appRowStatus,
  arrangeApps,
  type AppConnection,
  type DescribedApp,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Input } from "@novogent/ui/components/field";
import { Switch } from "@novogent/ui/components/switch";
import { Link } from "@tanstack/react-router";
import { Plus, Search } from "lucide-react";
import { useState, type ReactNode } from "react";

import { ListGroup } from "@/components/settings/list";

import { AppMark } from "./app-mark";

/** The Apps page's list: the Bot's apps with their switches, then the catalog, searchable. */
export function AppsList({
  botId,
  name,
  catalog,
  own,
  health,
  connections,
  onToggle,
  onConnect,
}: {
  botId: string;
  name: string;
  catalog: DescribedApp[];
  own: BotApp[];
  health: Record<string, AppHealth | "checking" | undefined>;
  connections: Record<string, AppConnection>;
  onToggle: (app: string, enabled: boolean) => void;
  onConnect: (app: CatalogApp) => void;
}) {
  const { t, i18n } = useTranslation();
  const [query, setQuery] = useState("");
  const arranged = arrangeApps(catalog, own, query, i18n.language);
  const nothing =
    query.trim() !== "" &&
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
          aria-label={t("apps.search")}
          placeholder={t("apps.search")}
          className="ps-11"
        />
      </div>

      {nothing ? (
        <p className="py-10 text-center text-subhead text-ink-2" role="status">
          {t("apps.noMatch", { query: query.trim() })}
        </p>
      ) : null}

      {query.trim() === "" || arranged.connected.length > 0 ? (
        <ListGroup title={t("apps.onBot", { name })}>
          {arranged.connected.length === 0 ? (
            <li className="px-4 py-5 text-subhead text-ink-2">{t("apps.noneOnBot", { name })}</li>
          ) : (
            arranged.connected.map((app) => (
              <ConnectedRow
                key={app.name}
                botId={botId}
                name={name}
                app={app}
                health={health[app.name]}
                signingIn={isSigningIn(connections[app.name])}
                onToggle={(enabled) => onToggle(app.name, enabled)}
              />
            ))
          )}
        </ListGroup>
      ) : null}

      <CatalogSection
        title={t("apps.everyday")}
        botId={botId}
        apps={arranged.everyday}
        connections={connections}
        onConnect={onConnect}
      />
      <CatalogSection
        title={t("apps.developer")}
        botId={botId}
        apps={arranged.developer}
        connections={connections}
        onConnect={onConnect}
        footer={
          query.trim() === "" ? (
            <li className="not-first:separator-t">
              <Link
                to="/bots/$botId/apps"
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
                <span className="flex-1 text-body font-medium">{t("apps.address.open")}</span>
              </Link>
            </li>
          ) : null
        }
      />
    </>
  );
}

const isSigningIn = (connection: AppConnection | undefined) =>
  connection?.phase === "adding" ||
  connection?.phase === "signing-in" ||
  connection?.phase === "blocked";

function ConnectedRow({
  botId,
  name,
  app,
  health,
  signingIn,
  onToggle,
}: {
  botId: string;
  name: string;
  app: BotApp;
  health: AppHealth | "checking" | undefined;
  signingIn: boolean;
  onToggle: (enabled: boolean) => void;
}) {
  const { t } = useTranslation();
  const status = appRowStatus(app, health, signingIn);
  const attention = status === "signin" || status === "down" || status === "signing-in";
  return (
    <li className="flex min-h-15 items-center gap-1 pe-2 not-first:separator-t">
      <Link
        to="/bots/$botId/apps"
        params={{ botId }}
        search={{ app: app.name }}
        className="pressable flex min-w-0 flex-1 items-center gap-3 py-3 ps-4"
      >
        <AppMark name={app.name} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-body font-medium">{appName(app.name)}</span>
          <span
            className={`block truncate text-footnote ${attention ? "text-warning" : "text-ink-2"}`}
          >
            {t(APP_ROW_STATUS_KEYS[status])}
          </span>
        </span>
      </Link>
      {app.managed ? null : (
        <Switch
          checked={app.enabled}
          onCheckedChange={onToggle}
          label={t("apps.switchLabel", { app: appName(app.name), name })}
        />
      )}
    </li>
  );
}

function CatalogSection({
  title,
  botId,
  apps,
  connections,
  onConnect,
  footer,
}: {
  title: string;
  botId: string;
  apps: DescribedApp[];
  connections: Record<string, AppConnection>;
  onConnect: (app: CatalogApp) => void;
  footer?: ReactNode;
}) {
  const { t } = useTranslation();
  if (apps.length === 0 && !footer) return null;
  return (
    <ListGroup title={title}>
      {apps.map((app) => {
        const busy = isSigningIn(connections[app.name]);
        return (
          <li
            key={app.name}
            className="flex min-h-15 items-center gap-2 pe-3 not-first:separator-t"
          >
            <Link
              to="/bots/$botId/apps"
              params={{ botId }}
              search={{ app: app.name }}
              className="pressable flex min-w-0 flex-1 items-center gap-3 py-3 ps-4"
            >
              <AppMark name={app.name} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-body font-medium">{appName(app.name)}</span>
                <span className="line-clamp-2 text-footnote text-ink-2">{app.description}</span>
              </span>
            </Link>
            <Button
              size="sm"
              disabled={busy}
              onClick={() => onConnect(app)}
              aria-label={t("apps.connectApp", { app: appName(app.name) })}
            >
              {busy ? t("apps.connecting") : t("apps.connect")}
            </Button>
          </li>
        );
      })}
      {footer}
    </ListGroup>
  );
}
