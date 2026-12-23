import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants, IconButton } from "@novogent/ui/components/button";
import { Spinner } from "@novogent/ui/components/spinner";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { PanelsTopLeft, Plus, RefreshCw } from "lucide-react";

import { ListSkeleton, LoadError, Notice } from "@/components/states";
import { openWorkspace } from "@/lib/desktop";
import { client, orpc } from "@/utils/orpc";

import { ListGroup, Row, Tile } from "./list";

export function Workspaces() {
  const { t } = useTranslation();
  const list = useQuery({
    ...orpc.workspaces.list.queryOptions(),
    meta: { ownErrorState: true },
    networkMode: "always",
    retry: false,
  });
  const refresh = () => list.refetch();
  const open = useMutation({
    retry: false,
    networkMode: "always",
    // The address can carry a setup code. Keep it out of the mutation cache.
    mutationFn: async (id: string) => {
      const { url } = await client.workspaces.open({ id });
      await openWorkspace(url);
    },
    onError: refresh,
  });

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
            onClick={() => void refresh()}
          >
            <RefreshCw aria-hidden />
          </IconButton>
        }
      >
        {!list.isError && list.data.length === 0 ? (
          <Row title={t("settings.workspaces.empty")} wrap />
        ) : null}
        {list.data.map((workspace) => {
          const opening = open.isPending && open.variables === workspace.id;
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
                ) : open.isError && open.variables === workspace.id ? (
                  <span role="alert">{t("settings.workspaces.openFailed")}</span>
                ) : null
              }
              trailing={
                <Button
                  size="sm"
                  aria-label={t("settings.workspaces.openNamed", { name: workspace.name })}
                  disabled={!workspace.available}
                  aria-busy={opening}
                  aria-disabled={workspace.available ? open.isPending : undefined}
                  icon={opening ? <Spinner /> : null}
                  onClick={() => {
                    if (!open.isPending) open.mutate(workspace.id);
                  }}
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
