import { useAccessStatus, useChangeLog } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { EmptyState, ListSkeleton, LoadError } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { ScrollText, Undo2 } from "lucide-react-native";
import { View } from "react-native";

import { useChangeLines, useUndoChange } from "@/components/company/changes";
import { useRosterWords } from "@/components/roster/words";
import { AccessUnread } from "@/components/settings/owner-only";
import { SettingsPage } from "@/components/settings/settings-page";

/**
 * The audit log (ADR-004): every company-layer change with who made it, newest first. The latest
 * change can be undone, and the undo shows as a change of its own. Only the superadmin reads it.
 */
export default function ChangesScreen() {
  const { t } = useTranslation();
  const words = useRosterWords();
  const access = useAccessStatus();
  const { log, entries } = useChangeLog(access.owner);
  const lines = useChangeLines();
  const undo = useUndoChange();

  return (
    <SettingsPage title={t("company.changes.title")} intro={t("company.changes.intro")}>
      {access.data?.superadmin === false ? (
        <EmptyState title={t("common.ownerOnly")} />
      ) : access.unread ? (
        <AccessUnread retry={access.retry} />
      ) : log.isPending ? (
        <ListSkeleton rows={4} />
      ) : log.isError ? (
        <LoadError message={t("company.changes.loadError")} onRetry={() => void log.refetch()} />
      ) : entries.length === 0 ? (
        <EmptyState title={t("company.changes.empty")} />
      ) : (
        <ListGroup>
          {entries.map((entry) => {
            const title = lines.title(entry);
            return (
              <Row
                key={entry.id}
                testID={`change-${entry.id}`}
                leading={<Tile icon={entry.undoes ? Undo2 : ScrollText} />}
                title={title}
                subtitle={[lines.detail(entry), words.time(entry.at, Date.now())]
                  .filter(Boolean)
                  .join(" · ")}
                trailing={
                  entry.undone ? (
                    <Text size="footnote" tone="ink-3">
                      {t("company.changes.undone")}
                    </Text>
                  ) : entry.undoable ? (
                    <Button
                      testID="undo-change"
                      size="sm"
                      disabled={undo.isPending}
                      accessibilityLabel={`${t("company.changes.undo")} ${title}`}
                      onPress={() => undo.mutate(entry.id)}
                    >
                      {t("company.changes.undo")}
                    </Button>
                  ) : undefined
                }
              />
            );
          })}
        </ListGroup>
      )}
      {log.hasNextPage ? (
        <View className="items-center">
          <Button busy={log.isFetchingNextPage} onPress={() => void log.fetchNextPage()}>
            {t("company.changes.older")}
          </Button>
        </View>
      ) : null}
    </SettingsPage>
  );
}
