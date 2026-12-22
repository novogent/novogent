import { BOT_ACTION_DAYS, type BotAction } from "@novogent/api/schemas/actions";
import { readableName } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useInfiniteQuery } from "@tanstack/react-query";

import { BotSubpage, useBotOf } from "@/components/connections/bot-subpage";
import { failureOf, LoadProblem } from "@/components/memory/load-state";
import { useFormat } from "@/components/settings/format";
import { ButtonRow, ListGroup, Row } from "@/components/settings/list";
import { ListSkeleton } from "@/components/states";
import { orpc } from "@/utils/orpc";

const PAGE = 50;

/** What a Bot did: each tool call the plugin recorded, newest first, by day. */
export function ActionsScreen({ botId }: { botId: string }) {
  const { t } = useTranslation();
  const { name } = useBotOf(botId);
  const format = useFormat();
  const log = useInfiniteQuery({
    ...orpc.actions.list.infiniteOptions({
      input: (cursor: string | undefined) => ({ botId, cursor, limit: PAGE }),
      initialPageParam: undefined,
      getNextPageParam: (page) => page.next ?? undefined,
    }),
    meta: { ownErrorState: true },
  });
  const days = byDay(log.data?.pages.flatMap((page) => page.actions) ?? []);

  return (
    <BotSubpage
      botId={botId}
      title={t("actions.title", { name })}
      intro={t("actions.intro", { name, count: BOT_ACTION_DAYS })}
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
          {t("actions.empty", { name, count: BOT_ACTION_DAYS })}
        </p>
      ) : (
        <div className="space-y-6">
          {days.map(({ key, day, actions }) => (
            <ListGroup key={key} title={`${format.weekday(day)} ${format.day(day)}`}>
              {actions.map((action) => (
                <Row
                  key={action.id}
                  id={`action-${action.id}`}
                  title={readableName(action.tool)}
                  subtitle={[
                    action.outcome === "ok" ? "" : t(`actions.${action.outcome}`),
                    action.summary ?? t("actions.private"),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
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

/** Actions by the local day they ran on, newest day first, as they arrive newest first. */
function byDay(actions: BotAction[]): { key: string; day: Date; actions: BotAction[] }[] {
  const days: { key: string; day: Date; actions: BotAction[] }[] = [];
  for (const action of actions) {
    const at = action.at;
    const key = `${at.getFullYear()}-${at.getMonth()}-${at.getDate()}`;
    const last = days.at(-1);
    if (last?.key === key) last.actions.push(action);
    else days.push({ key, day: at, actions: [action] });
  }
  return days;
}
