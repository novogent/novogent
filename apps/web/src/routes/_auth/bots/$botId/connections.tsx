import type { CatalogConnection, ConnectionHealth } from "@novogent/api/schemas/connections";
import { connectionName, isSecureReturn, useConnect } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { buttonVariants } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { BotGate, useBotRights } from "@/components/bot-page/rights";
import { AddressForm } from "@/components/connections/address-form";
import { BotSubpage, useBotOf } from "@/components/connections/bot-subpage";
import { ConnectionDetail } from "@/components/connections/connection-detail";
import { ConnectionsList } from "@/components/connections/connections-list";
import { openSignInWindow } from "@/components/connections/sign-in-window";
import { ListSkeleton, LoadError, Notice } from "@/components/states";
import { client, orpc } from "@/utils/orpc";

type Search = { connection?: string; add?: "address" };

export const Route = createFileRoute("/_auth/bots/$botId/connections")({
  validateSearch: (search: Record<string, unknown>): Search => ({
    connection:
      typeof search.connection === "string" && /^[a-z0-9][a-z0-9_.-]{0,63}$/.test(search.connection)
        ? search.connection
        : undefined,
    add: search.add === "address" ? "address" : undefined,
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
  const queryClient = useQueryClient();
  const { name, others } = useBotOf(botId);
  const owner = useBotRights(botId).may("owner");
  const overview = useQuery({
    ...orpc.connections.overview.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
  });
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({
        queryKey: orpc.connections.overview.key({ input: { botId } }),
      }),
      queryClient.invalidateQueries({ queryKey: orpc.connections.summary.key() }),
      queryClient.invalidateQueries({ queryKey: orpc.connections.health.key() }),
    ]);
  const flow = useConnect({
    client,
    botId,
    returnOrigin: window.location.origin,
    onChange: () => void refresh(),
  });
  const [taken, setTaken] = useState(false);

  const data = overview.data?.available ? overview.data : null;
  const switchedOn = (data?.connections ?? []).filter(
    (connection) => connection.enabled && !connection.managed,
  );
  const healthQueries = useQueries({
    queries: switchedOn.map((connection) => ({
      ...orpc.connections.health.queryOptions({
        input: { botId, connection: connection.name },
      }),
      staleTime: 5 * 60_000,
      retry: false,
      meta: { ownErrorState: true },
    })),
  });
  const health: Record<string, ConnectionHealth | "checking" | undefined> = Object.fromEntries(
    switchedOn.map((connection, i) => {
      const query = healthQueries[i];
      return [connection.name, query?.isPending ? "checking" : query?.data?.health];
    }),
  );

  const toggle = useMutation(
    orpc.connections.setEnabled.mutationOptions({
      onSettled: () => void refresh(),
      onError: () => toast.error(t("connections.failure.saveFailed")),
    }),
  );
  const remove = useMutation(
    orpc.connections.remove.mutationOptions({
      onSuccess: (_, input) => {
        void refresh();
        void navigate({ search: {} });
        const label = connectionName(input.connection);
        toast(t("connections.detail.removed", { service: label, name }), {
          action: {
            label: t("connections.detail.undo"),
            onClick: () => {
              const entry = data?.catalog.find((candidate) => candidate.name === input.connection);
              void flow.connect(input.connection, signInFor(entry));
            },
          },
        });
      },
      onError: () => toast.error(t("connections.failure.saveFailed")),
    }),
  );

  const opening = (connection: string) =>
    openSignInWindow(t("connections.detail.opening", { service: connectionName(connection) }));

  const signInFor = (entry: CatalogConnection | undefined) =>
    entry?.signIn === "browser" ? opening(entry.name) : null;

  const connectFromList = (entry: CatalogConnection) => {
    void navigate({ search: { connection: entry.name } });
    void flow.connect(entry.name, signInFor(entry));
  };

  const body = () => {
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
          taken={taken}
          busy={Object.values(flow.attempts).some((attempt) => attempt.phase === "adding")}
          onAdd={(input) => {
            setTaken(false);
            const tab = input.signIn === "browser" ? openSignInWindow(input.name) : null;
            void flow.addByAddress(input, tab).then((added) => {
              if (!added) return setTaken(true);
              void navigate({ search: { connection: input.name } });
            });
          }}
        />
      );
    }

    if (search.connection) {
      const connection = search.connection;
      const entry = data.catalog.find((candidate) => candidate.name === connection);
      const own = data.connections.find((candidate) => candidate.name === connection);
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
          attempt={flow.attempts[connection]}
          others={others}
          onConnect={(signIn) => void flow.connect(connection, signIn ? opening(connection) : null)}
          onReopen={() => flow.reopen(connection, opening(connection))}
          onCancel={() => void flow.cancel(connection)}
          onToggle={(enabled) => toggle.mutate({ botId, connection, enabled })}
          onRemove={() => remove.mutate({ botId, connection })}
        />
      );
    }

    return (
      <ConnectionsList
        botId={botId}
        name={name}
        catalog={data.catalog.map((entry) => ({
          ...entry,
          description: t(`connections.about.${entry.name}`, { defaultValue: "" }),
        }))}
        own={data.connections}
        canChange={owner}
        health={health}
        attempts={flow.attempts}
        onToggle={(connection, enabled) => toggle.mutate({ botId, connection, enabled })}
        onConnect={connectFromList}
      />
    );
  };

  const nested = search.connection !== undefined || search.add !== undefined;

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
          <ChevronLeft className="rtl:rotate-180" aria-hidden />
          {t("connections.title")}
        </Link>
      ) : null}
      {body()}
    </BotSubpage>
  );
}
