import type { ConnectionTools as Offer } from "@novogent/api/schemas/connections";
import { connectionName } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Switch } from "@novogent/ui/components/switch";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { ButtonRow, ListGroup, Row } from "@/components/settings/list";
import { ListSkeleton, LoadError, Notice } from "@/components/states";
import { orpc } from "@/utils/orpc";

/**
 * Which of a connection's tools the Bot gets, a switch each. The list opens on request, because
 * reading it connects to the service.
 */
export function ConnectionTools({
  botId,
  name,
  connection,
  canChange,
}: {
  botId: string;
  name: string;
  connection: string;
  canChange: boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const service = connectionName(connection);
  const title = t("connections.tools.title", { name });
  if (!open)
    return (
      <ListGroup title={title}>
        <ButtonRow
          id="connection-tools"
          title={<span className="text-accent">{t("connections.tools.show")}</span>}
          onClick={() => setOpen(true)}
        />
      </ListGroup>
    );
  return (
    <Tools
      botId={botId}
      name={name}
      connection={connection}
      canChange={canChange}
      service={service}
      title={title}
    />
  );
}

function Tools({
  botId,
  name,
  connection,
  canChange,
  service,
  title,
}: {
  botId: string;
  name: string;
  connection: string;
  canChange: boolean;
  service: string;
  title: string;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const input = { botId, connection };
  const queryKey = orpc.connections.tools.queryKey({ input });
  const offer = useQuery({
    ...orpc.connections.tools.queryOptions({ input }),
    staleTime: 60_000,
    retry: false,
    meta: { ownErrorState: true },
  });
  const save = useMutation(
    orpc.connections.setTools.mutationOptions({
      // Each save carries the whole choice, so a later one never overtakes an earlier one.
      scope: { id: `connection-tools:${botId}:${connection}` },
      onError: () => {
        toast.error(t("connections.failure.saveFailed"));
        void queryClient.invalidateQueries({ queryKey });
      },
    }),
  );

  if (offer.isPending)
    return (
      <section>
        <p role="status" className="px-1 pb-1.5 text-footnote text-ink-2">
          {t("connections.tools.loading", { service })}
        </p>
        <ListSkeleton rows={4} />
      </section>
    );
  if (offer.isError || offer.data.health !== "ok") {
    const signIn = offer.data?.health === "signin";
    return (
      <LoadError
        message={t(signIn ? "connections.detail.checkSignIn" : "connections.detail.checkDown", {
          service,
        })}
        onRetry={() => void offer.refetch()}
      />
    );
  }

  const { data } = offer;
  const put = (next: Offer) => {
    queryClient.setQueryData(queryKey, next);
    const names = (on: boolean) => next.tools.flatMap((tool) => (tool.on === on ? tool.name : []));
    save.mutate({ ...input, on: names(true), off: names(false), later: next.later });
  };
  const switchAll = (on: boolean) => {
    put({ ...data, tools: data.tools.map((tool) => ({ ...tool, on })) });
    toast(t("connections.tools.saved", { name, service }), {
      action: { label: t("connections.detail.undo"), onClick: () => put(data) },
    });
  };
  const on = data.tools.filter((tool) => tool.on).length;
  const all = data.tools.length;
  if (all === 0) return <Notice>{t("connections.tools.none", { service })}</Notice>;

  return (
    <div className="space-y-4" data-connection-tools>
      <ListGroup
        title={title}
        aside={
          <span className="tabular-nums">{t("connections.tools.chosen", { on, count: all })}</span>
        }
        footer={canChange ? t("connections.tools.note", { name }) : undefined}
      >
        {data.tools.map((tool) => (
          <Row
            key={tool.name}
            wrap
            title={<span className="break-all select-text">{tool.name}</span>}
            subtitle={tool.description || undefined}
            trailing={
              <Switch
                disabled={!canChange}
                checked={tool.on}
                label={tool.name}
                onCheckedChange={(next) =>
                  put({
                    ...data,
                    tools: data.tools.map((each) =>
                      each.name === tool.name ? { ...each, on: next } : each,
                    ),
                  })
                }
              />
            }
          />
        ))}
      </ListGroup>
      <ListGroup>
        <Row
          wrap
          title={t("connections.tools.later", { service })}
          subtitle={t(data.later ? "connections.tools.laterOn" : "connections.tools.laterOff")}
          trailing={
            <Switch
              id="connection-tools-later"
              disabled={!canChange}
              checked={data.later}
              label={t("connections.tools.later", { service })}
              onCheckedChange={(later) => put({ ...data, later })}
            />
          }
        />
      </ListGroup>
      {canChange ? (
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            data-action="all-tools-on"
            disabled={on === all}
            onClick={() => switchAll(true)}
          >
            {t("connections.tools.allOn")}
          </Button>
          <Button
            size="sm"
            data-action="all-tools-off"
            disabled={on === 0}
            onClick={() => switchAll(false)}
          >
            {t("connections.tools.allOff")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
