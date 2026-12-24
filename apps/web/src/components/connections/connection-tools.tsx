import { connectionName } from "@novogent/core";
import { useConnectionTools } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Switch } from "@novogent/ui/components/switch";
import { useState } from "react";

import { ButtonRow, ListGroup, Row } from "@/components/settings/list";
import { ListSkeleton, LoadError, Notice } from "@/components/states";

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
  const { offer, problem, switchTool, switchLater, switchAll } = useConnectionTools({
    botId,
    name,
    connection,
  });

  if (offer.isPending)
    return (
      <section>
        <p role="status" className="px-1 pb-1.5 text-footnote text-ink-2">
          {t("connections.tools.loading", { service })}
        </p>
        <ListSkeleton rows={4} />
      </section>
    );
  if (problem !== null || !offer.data)
    return (
      <LoadError
        message={problem ?? t("connections.detail.checkDown", { service })}
        onRetry={() => void offer.refetch()}
      />
    );

  const { data } = offer;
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
                onCheckedChange={(next) => switchTool(tool.name, next)}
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
              onCheckedChange={switchLater}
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
