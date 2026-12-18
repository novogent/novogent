import type { AppHealth, CatalogApp } from "@novogent/api/schemas/apps";
import { appName, isSecureReturn, useAppConnect } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { buttonVariants } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { AddressForm } from "@/components/apps/address-form";
import { AppDetail } from "@/components/apps/app-detail";
import { AppsList } from "@/components/apps/apps-list";
import { BotSubpage, useBotOf } from "@/components/apps/bot-subpage";
import { openSignInWindow } from "@/components/apps/sign-in-window";
import { ListSkeleton, LoadError, Notice } from "@/components/states";
import { client, orpc } from "@/utils/orpc";

type Search = { app?: string; add?: "address" };

export const Route = createFileRoute("/_auth/bots/$botId/apps")({
  validateSearch: (search: Record<string, unknown>): Search => ({
    app:
      typeof search.app === "string" && /^[a-z0-9][a-z0-9_.-]{0,63}$/.test(search.app)
        ? search.app
        : undefined,
    add: search.add === "address" ? "address" : undefined,
  }),
  component: AppsScreen,
});

function AppsScreen() {
  const { botId } = Route.useParams();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { name, others } = useBotOf(botId);
  const overview = useQuery({
    ...orpc.apps.overview.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
  });
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: orpc.apps.overview.key({ input: { botId } }) }),
      queryClient.invalidateQueries({ queryKey: orpc.apps.summary.key() }),
      queryClient.invalidateQueries({ queryKey: orpc.apps.health.key() }),
    ]);
  const flow = useAppConnect({
    client,
    botId,
    returnOrigin: window.location.origin,
    onChange: () => void refresh(),
  });
  const [taken, setTaken] = useState(false);

  const data = overview.data?.available ? overview.data : null;
  const switchedOn = (data?.apps ?? []).filter((app) => app.enabled && !app.managed);
  const healthQueries = useQueries({
    queries: switchedOn.map((app) => ({
      ...orpc.apps.health.queryOptions({ input: { botId, app: app.name } }),
      staleTime: 5 * 60_000,
      retry: false,
      meta: { ownErrorState: true },
    })),
  });
  const health: Record<string, AppHealth | "checking" | undefined> = Object.fromEntries(
    switchedOn.map((app, i) => {
      const query = healthQueries[i];
      return [app.name, query?.isPending ? "checking" : query?.data?.health];
    }),
  );

  const toggle = useMutation(
    orpc.apps.setEnabled.mutationOptions({
      onSettled: () => void refresh(),
      onError: () => toast.error(t("apps.failure.saveFailed")),
    }),
  );
  const remove = useMutation(
    orpc.apps.remove.mutationOptions({
      onSuccess: (_, input) => {
        void refresh();
        void navigate({ search: {} });
        const label = appName(input.app);
        toast(t("apps.detail.removed", { app: label, name }), {
          action: {
            label: t("apps.detail.undo"),
            onClick: () => {
              const entry = data?.catalog.find((candidate) => candidate.name === input.app);
              void flow.connect(input.app, signInFor(entry));
            },
          },
        });
      },
      onError: () => toast.error(t("apps.failure.saveFailed")),
    }),
  );

  const signInFor = (entry: CatalogApp | undefined) =>
    entry?.signIn === "browser"
      ? openSignInWindow(t("apps.detail.opening", { app: appName(entry.name) }))
      : null;

  const connectFromList = (entry: CatalogApp) => {
    void navigate({ search: { app: entry.name } });
    void flow.connect(entry.name, signInFor(entry));
  };

  const body = () => {
    if (overview.isPending) return <ListSkeleton rows={5} />;
    if (overview.isError) {
      return (
        <LoadError
          botId={botId}
          message={t("apps.loadError")}
          onRetry={() => void overview.refetch()}
        />
      );
    }
    if (!data) return <Notice>{t("apps.unavailable")}</Notice>;

    if (search.add === "address") {
      return (
        <AddressForm
          name={name}
          taken={taken}
          busy={Object.values(flow.connections).some((connection) => connection.phase === "adding")}
          onAdd={(input) => {
            setTaken(false);
            const tab = input.signIn === "browser" ? openSignInWindow(input.name) : null;
            void flow.addByAddress(input, tab).then((added) => {
              if (!added) return setTaken(true);
              void navigate({ search: { app: input.name } });
            });
          }}
        />
      );
    }

    if (search.app) {
      const app = search.app;
      const entry = data.catalog.find((candidate) => candidate.name === app);
      const own = data.apps.find((candidate) => candidate.name === app);
      if (!entry && !own) return <Notice>{t("apps.noMatch", { query: appName(app) })}</Notice>;
      return (
        <AppDetail
          botId={botId}
          name={name}
          app={app}
          entry={entry}
          own={own}
          connection={flow.connections[app]}
          others={others}
          onConnect={(signIn) =>
            void flow.connect(
              app,
              signIn ? openSignInWindow(t("apps.detail.opening", { app: appName(app) })) : null,
            )
          }
          onReopen={() =>
            flow.reopen(app, openSignInWindow(t("apps.detail.opening", { app: appName(app) })))
          }
          onCancel={() => void flow.cancel(app)}
          onToggle={(enabled) => toggle.mutate({ botId, app, enabled })}
          onRemove={() => remove.mutate({ botId, app })}
        />
      );
    }

    return (
      <AppsList
        botId={botId}
        name={name}
        catalog={data.catalog.map((app) => ({
          ...app,
          description: t(`apps.about.${app.name}`, { defaultValue: "" }),
        }))}
        own={data.apps}
        health={health}
        connections={flow.connections}
        onToggle={(app, enabled) => toggle.mutate({ botId, app, enabled })}
        onConnect={connectFromList}
      />
    );
  };

  const nested = search.app !== undefined || search.add !== undefined;

  return (
    <BotSubpage
      botId={botId}
      title={t("apps.title")}
      intro={
        <>
          <p>{t("apps.intro", { name })}</p>
          {isSecureReturn(window.location) ? null : (
            <div className="mt-3">
              <Notice tone="warning">{t("apps.insecure")}</Notice>
            </div>
          )}
        </>
      }
    >
      {nested ? (
        <Link
          to="/bots/$botId/apps"
          params={{ botId }}
          search={{}}
          className={cn(buttonVariants({ variant: "accent" }), "-ms-3 mb-3")}
        >
          <ChevronLeft className="rtl:rotate-180" aria-hidden />
          {t("apps.title")}
        </Link>
      ) : null}
      {body()}
    </BotSubpage>
  );
}
