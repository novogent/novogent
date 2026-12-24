import { useServerWorkspaces } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants, IconButton } from "@novogent/ui/components/button";
import { Spinner } from "@novogent/ui/components/spinner";
import { Link } from "@tanstack/react-router";
import { PanelsTopLeft, Plus, RefreshCw } from "lucide-react";

import { ListSkeleton, LoadError, Notice } from "@/components/states";
import { openWorkspace } from "@/lib/desktop";

import { ListGroup, Row, Tile } from "./list";

export function Workspaces() {
  const { t } = useTranslation();
  const { list, refresh, open, opening: at, failed } = useServerWorkspaces(openWorkspace);

  if (list.data === null) return null;
  if (list.isPending) return <ListSkeleton rows={2} />;
  if (!list.data) {
    return <LoadError message={t("settings.workspaces.loadFailed")} onRetry={refresh} />;
  }
  return (
    <section id="workspaces" className="scroll-mt-20 space-y-3">
      <ListGroup
        title={t("settings.workspaces.title")}
        aside={
          <IconButton
            size="sm"
            label={t("settings.workspaces.refresh")}
            disabled={list.isFetching}
            onClick={refresh}
          >
            <RefreshCw aria-hidden />
          </IconButton>
        }
      >
        {!list.isError && list.data.length === 0 ? (
          <Row title={t("settings.workspaces.empty")} wrap />
        ) : null}
        {list.data.map((workspace) => {
          const opening = at === workspace.id;
          return (
            <Row
              key={workspace.id}
              icon={
                <Tile>
                  <PanelsTopLeft />
                </Tile>
              }
              title={workspace.name}
              wrap
              subtitle={
                !workspace.available ? (
                  t("settings.workspaces.unavailable")
                ) : failed === workspace.id ? (
                  <span role="alert">{t("settings.workspaces.openFailed")}</span>
                ) : null
              }
              trailing={
                <Button
                  size="sm"
                  aria-label={t("settings.workspaces.openNamed", { name: workspace.name })}
                  disabled={!workspace.available}
                  aria-busy={opening}
                  aria-disabled={workspace.available ? at !== null : undefined}
                  icon={opening ? <Spinner /> : null}
                  onClick={() => open(workspace.id)}
                >
                  {t("settings.workspaces.open")}
                </Button>
              }
            />
          );
        })}
      </ListGroup>
      <Link
        id="create-workspace"
        to="/welcome/workspace"
        className={buttonVariants({ size: "lg" })}
      >
        <Plus aria-hidden />
        {t("settings.workspaces.create")}
      </Link>
      {list.isError ? <Notice tone="danger">{t("settings.workspaces.loadFailed")}</Notice> : null}
    </section>
  );
}
