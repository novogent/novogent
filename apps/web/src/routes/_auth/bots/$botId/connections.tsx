import { connectionName, isSecureReturn } from "@novogent/core";
import { useBotConnections, useHostedApps } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { buttonVariants } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";

import { BotGate, useBotRights } from "@/components/bot-page/rights";
import { AddressForm } from "@/components/connections/address-form";
import { AppDetail } from "@/components/connections/app-detail";
import { BotSubpage, useBotOf } from "@/components/connections/bot-subpage";
import { ConnectionDetail } from "@/components/connections/connection-detail";
import { ConnectionsList } from "@/components/connections/connections-list";
import { openSignInWindow } from "@/components/connections/sign-in-window";
import { ListSkeleton, LoadError, Notice } from "@/components/states";

/** `app` is one Hermes connects through its maker; `connection` one this Bot has for itself. */
type Search = { connection?: string; add?: "address"; app?: string };

export const Route = createFileRoute("/_auth/bots/$botId/connections")({
  validateSearch: (search: Record<string, unknown>): Search => ({
    connection:
      typeof search.connection === "string" && /^[a-z0-9][a-z0-9_.-]{0,63}$/.test(search.connection)
        ? search.connection
        : undefined,
    add: search.add === "address" ? "address" : undefined,
    app:
      typeof search.app === "string" && /^[a-z0-9][a-z0-9_-]{0,127}$/.test(search.app)
        ? search.app
        : undefined,
  }),
  component: ConnectionsRoute,
});

function ConnectionsRoute() {
  const { botId } = Route.useParams();
  const { t } = useTranslation();
  return (
    <BotGate botId={botId} need="manage" title={t("connections.title")}>
      <ConnectionsScreen />
    </BotGate>
  );
}

function ConnectionsScreen() {
  const { botId } = Route.useParams();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { t } = useTranslation();
  const { name, others } = useBotOf(botId);
  const owner = useBotRights(botId).may("owner");
  const page = useBotConnections({
    botId,
    name,
    returnOrigin: window.location.origin,
    openWindow: openSignInWindow,
    onRemoved: () => void navigate({ search: {} }),
  });
  const { overview, data } = page;
  const apps = useHostedApps(botId, "", owner);

  const appBody = (slug: string) => {
    if (apps.loading) return <ListSkeleton rows={4} />;
    if (apps.failed) {
      return <LoadError message={t("connections.apps.loadFailed")} onRetry={apps.retry} />;
    }
    const app = apps.appOf(slug);
    if (!app) return <Notice>{t("connections.noMatch", { query: slug })}</Notice>;
    return (
      <AppDetail
        key={slug}
        botId={botId}
        name={name}
        app={app}
        accounts={apps.accountsOf(slug)}
        canChange={owner}
        direct={page.entryOf(slug) !== undefined}
      />
    );
  };

  const body = () => {
    if (search.app) return appBody(search.app);
    if (overview.isPending) return <ListSkeleton rows={5} />;
    if (overview.isError) {
      return (
        <LoadError
          botId={botId}
          message={t("connections.loadError")}
          onRetry={() => void overview.refetch()}
        />
      );
    }
    if (!data) return <Notice>{t("connections.unavailable")}</Notice>;

    if (search.add === "address" && owner) {
      return (
        <AddressForm
          name={name}
          taken={page.taken}
          busy={page.adding}
          onAdd={(input) =>
            void page.addByAddress(input).then((added) => {
              if (added) void navigate({ search: { connection: input.name } });
            })
          }
        />
      );
    }

    if (search.connection) {
      const connection = search.connection;
      const entry = page.entryOf(connection);
      const own = page.ownOf(connection);
      if (!entry && !own) {
        return <Notice>{t("connections.noMatch", { query: connectionName(connection) })}</Notice>;
      }
      return (
        <ConnectionDetail
          botId={botId}
          name={name}
          connection={connection}
          entry={entry}
          own={own}
          canChange={owner}
          attempt={page.attempts[connection]}
          others={others}
          onConnect={(signIn) => page.connect(connection, signIn)}
          onReopen={() => page.reopen(connection)}
          onCancel={() => page.cancel(connection)}
          onToggle={(enabled) => page.toggle(connection, enabled)}
          onRemove={() => page.remove(connection)}
        />
      );
    }

    return (
      <ConnectionsList
        botId={botId}
        name={name}
        catalog={page.catalog}
        own={data.connections}
        canChange={owner}
        health={page.health}
        attempts={page.attempts}
        onToggle={page.toggle}
        onConnect={(entry) => {
          void navigate({ search: { connection: entry.name } });
          page.connect(entry.name, entry.signIn === "browser");
        }}
      />
    );
  };

  const nested =
    search.connection !== undefined || search.add !== undefined || search.app !== undefined;

  return (
    <BotSubpage
      botId={botId}
      title={t("connections.title")}
      intro={
        <>
          <p>{t("connections.intro", { name })}</p>
          {isSecureReturn(window.location) ? null : (
            <div className="mt-3">
              <Notice tone="warning">{t("connections.insecure")}</Notice>
            </div>
          )}
        </>
      }
    >
      {nested ? (
        <Link
          to="/bots/$botId/connections"
          params={{ botId }}
          search={{}}
          className={cn(buttonVariants({ variant: "accent" }), "-ms-3 mb-3")}
        >
          <ChevronLeft aria-hidden />
          {t("connections.title")}
        </Link>
      ) : null}
      {body()}
    </BotSubpage>
  );
}
