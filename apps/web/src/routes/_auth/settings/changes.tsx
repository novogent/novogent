import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { ScrollText, Undo2 } from "lucide-react";

import { useChangeLines, useUndoChange } from "@/components/company/changes";
import { useRosterWords } from "@/components/roster/words";
import { ListGroup, Row, Tile } from "@/components/settings/list";
import { SettingsPage } from "@/components/settings/settings-page";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";
import { orpc } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/settings/changes")({
  component: ChangesScreen,
});

const PAGE = 30;

/**
 * The audit log (ADR-004): every company-layer change with who made it, newest first. The latest
 * change can be undone, and the undo shows as a change of its own. Only the superadmin reads it.
 */
function ChangesScreen() {
  const { t } = useTranslation();
  const words = useRosterWords();
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const log = useInfiniteQuery({
    ...orpc.company.audit.infiniteOptions({
      input: (cursor: string | undefined) => ({ cursor, limit: PAGE }),
      initialPageParam: undefined,
      getNextPageParam: (page) => page.next ?? undefined,
    }),
    enabled: access.data?.superadmin === true,
    meta: { ownErrorState: true },
  });
  const lines = useChangeLines();
  const undo = useUndoChange();

  const entries = log.data?.pages.flatMap((page) => page.entries) ?? [];

  return (
    <SettingsPage title={t("company.changes.title")} intro={t("company.changes.intro")}>
      {access.data?.superadmin === false ? (
        <EmptyState id="changes-owner">{t("settings.readOnly")}</EmptyState>
      ) : log.isPending ? (
        <ListSkeleton label={t("common.loading")} rows={4} />
      ) : log.isError ? (
        <LoadError
          message={t("company.changes.loadError")}
          retry={t("common.retry")}
          onRetry={() => void log.refetch()}
        />
      ) : entries.length === 0 ? (
        <EmptyState id="changes-empty">{t("company.changes.empty")}</EmptyState>
      ) : (
        <ListGroup>
          {entries.map((entry) => {
            const title = lines.title(entry);
            const fields = lines.detail(entry);
            return (
              <Row
                key={entry.id}
                id={`change-${entry.id}`}
                icon={<Tile>{entry.undoes ? <Undo2 /> : <ScrollText />}</Tile>}
                title={title}
                wrap
                subtitle={[fields, words.time(entry.at, Date.now())].filter(Boolean).join(" · ")}
                trailing={
                  entry.undone ? (
                    <span className="shrink-0 text-footnote text-ink-3">
                      {t("company.changes.undone")}
                    </span>
                  ) : entry.undoable ? (
                    <Button
                      size="sm"
                      onClick={() => undo.mutate(entry.id)}
                      disabled={undo.isPending}
                      data-action="undo"
                    >
                      {t("company.changes.undo")}
                      <span className="sr-only"> {title}</span>
                    </Button>
                  ) : null
                }
              />
            );
          })}
        </ListGroup>
      )}
      {log.hasNextPage ? (
        <div className="flex justify-center">
          <Button onClick={() => void log.fetchNextPage()} busy={log.isFetchingNextPage}>
            {t("company.changes.older")}
          </Button>
        </div>
      ) : null}
    </SettingsPage>
  );
}
