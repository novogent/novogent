import type { useHostedApps } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";

import { ButtonRow, ListGroup } from "@/components/settings/list";
import { ListSkeleton, Notice } from "@/components/states";

import { ConnectionMark } from "./connection-mark";

/** The apps Hermes connects through its maker, above the Bot's own connections. */
export function EverydayApps({
  botId,
  apps,
}: {
  botId: string;
  apps: ReturnType<typeof useHostedApps>;
}) {
  const { t } = useTranslation();
  if (apps.loading) return <ListSkeleton rows={4} />;
  if (apps.failed) {
    return (
      <Notice
        tone="warning"
        role="status"
        action={
          <Button size="sm" onClick={apps.retry}>
            {t("common.retry")}
          </Button>
        }
      >
        {t("connections.apps.loadFailed")}
      </Notice>
    );
  }
  if (apps.apps.length === 0) return null;
  return (
    <ListGroup
      title={t("connections.apps.title")}
      footer={<span id="everyday-apps-asked">{t("connections.apps.asked")}</span>}
    >
      {apps.apps.map((app) => {
        const accounts = apps.accountsOf(app.slug);
        const needsSignIn = accounts.some((account) => account.state === "ended");
        const connected = accounts.some((account) => account.state === "active");
        return (
          <li key={app.slug} className="not-first:separator-t">
            <Link
              to="/bots/$botId/connections"
              params={{ botId }}
              search={{ app: app.slug }}
              className="pressable flex min-h-15 items-center gap-3 py-3 ps-4 pe-3.5 focus-visible:-outline-offset-2"
            >
              <ConnectionMark name={app.name} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-body font-medium">{app.name}</span>
                <span
                  className={`line-clamp-2 text-footnote ${needsSignIn ? "text-warning" : "text-ink-2"}`}
                >
                  {needsSignIn
                    ? t("connections.apps.endedAccount")
                    : connected
                      ? t("connections.apps.connected")
                      : app.description}
                </span>
              </span>
              <ChevronRight
                className="-me-1 size-4 shrink-0 text-ink-3"
                strokeWidth={2}
                aria-hidden
              />
            </Link>
          </li>
        );
      })}
      {apps.more === null ? null : (
        <ButtonRow
          id="everyday-apps-all"
          title={
            <span className="text-accent">
              {t("connections.apps.showAll", { total: apps.more })}
            </span>
          }
          onClick={apps.showAll}
        />
      )}
    </ListGroup>
  );
}
