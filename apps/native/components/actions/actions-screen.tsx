import { useBotActions } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { ListGroup, Row } from "@novogent/ui-native/components/list";
import { EmptyState, ListSkeleton } from "@novogent/ui-native/components/states";
import { View } from "react-native";

import { BotSubpage, useBotOf } from "@/components/connections/bot-subpage";
import { failureOf, LoadProblem } from "@/components/memory/load-state";
import { useFormat } from "@/components/settings/format";

/** What a Bot did: each tool call the plugin recorded, newest first, by day. */
export function ActionsScreen({ botId }: { botId: string }) {
  const { t } = useTranslation();
  const { name } = useBotOf(botId);
  const format = useFormat();
  const { log, kept, days, words } = useBotActions(botId);
  return (
    <BotSubpage
      botId={botId}
      title={t("actions.title", { name })}
      intro={t("actions.intro", { name, count: kept })}
    >
      {log.isPending ? (
        <ListSkeleton rows={6} />
      ) : log.isError ? (
        <LoadProblem
          botId={botId}
          failure={failureOf(log.error)}
          message={t("actions.loadFailed", { name })}
          onRetry={() => void log.refetch()}
        />
      ) : days.length === 0 ? (
        <EmptyState title={t("actions.empty", { name, count: kept })} />
      ) : (
        <>
          {days.map(({ key, day, actions }) => (
            <ListGroup key={key} title={`${format.weekday(day)} ${format.day(day)}`}>
              {actions.map((action) => {
                const { title, line } = words(action);
                return (
                  <Row
                    key={action.id}
                    testID={`action-${action.id}`}
                    title={title}
                    subtitle={line}
                    detail={format.time(action.at)}
                  />
                );
              })}
            </ListGroup>
          ))}
          {log.hasNextPage ? (
            <View className="items-center">
              <Button busy={log.isFetchingNextPage} onPress={() => void log.fetchNextPage()}>
                {t("actions.earlier")}
              </Button>
            </View>
          ) : null}
        </>
      )}
    </BotSubpage>
  );
}
