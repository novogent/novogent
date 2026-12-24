import { useBotActions } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";

import { BotSubpage, useBotOf } from "@/components/connections/bot-subpage";
import { failureOf, LoadProblem } from "@/components/memory/load-state";
import { useFormat } from "@/components/settings/format";
import { ButtonRow, ListGroup, Row } from "@/components/settings/list";
import { ListSkeleton } from "@/components/states";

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
        <p className="card px-4 py-5 text-subhead text-pretty text-ink-2">
          {t("actions.empty", { name, count: kept })}
        </p>
      ) : (
        <div className="space-y-6">
          {days.map(({ key, day, actions }) => (
            <ListGroup key={key} title={`${format.weekday(day)} ${format.day(day)}`}>
              {actions.map((action) => (
                <Row
                  key={action.id}
                  id={`action-${action.id}`}
                  title={words(action).title}
                  subtitle={words(action).line}
                  detail={format.time(action.at)}
                />
              ))}
            </ListGroup>
          ))}
          {log.hasNextPage ? (
            <ListGroup>
              <ButtonRow
                title={t("actions.earlier")}
                disabled={log.isFetchingNextPage}
                onClick={() => void log.fetchNextPage()}
              />
            </ListGroup>
          ) : null}
        </div>
      )}
    </BotSubpage>
  );
}
