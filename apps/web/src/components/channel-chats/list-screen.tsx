import type { ChannelPeer } from "@novogent/api/schemas/channel-chats";
import { platformName } from "@novogent/core";
import { useChannelChats, useWhen } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { SearchField } from "@novogent/ui/components/search-field";
import { Lock } from "lucide-react";
import type { ReactNode } from "react";

import { BotSubpage } from "@/components/connections/bot-subpage";
import { MarkedWords } from "@/components/marked-words";
import { platformIcon } from "@/components/messaging/glyph";
import { LinkRow, ListGroup, Tile } from "@/components/settings/list";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";

type Chats = ReturnType<typeof useChannelChats>;

/** What people write to a Bot in messaging apps, the latest first, with a search of its own. */
export function ChannelChatsScreen({ botId }: { botId: string }) {
  const { t } = useTranslation();
  const view = useChannelChats(botId);
  const { query, name, chats, closed, any, words } = view;
  return (
    <BotSubpage
      botId={botId}
      title={t("messaging.chats.title")}
      intro={t("messaging.chats.intro", { name })}
    >
      {query.isPending ? (
        <ListSkeleton rows={4} />
      ) : query.isError && !any ? (
        <LoadError
          botId={botId}
          message={t("messaging.chats.failed", { name })}
          onRetry={() => void query.refetch()}
        />
      ) : !any ? (
        <EmptyState id="conversations-empty">{t("messaging.chats.empty", { name })}</EmptyState>
      ) : (
        <div className="space-y-6">
          {chats.length > 0 || query.hasNextPage ? (
            <SearchField
              label={t("messaging.chats.search")}
              value={view.typed}
              onChange={view.setTyped}
            />
          ) : null}
          {view.searching ? (
            <Found botId={botId} view={view} />
          ) : (
            <>
              {chats.length > 0 ? (
                <div id="conversations">
                  <ListGroup>
                    {chats.map((chat) => (
                      <ChatRow
                        key={chat.id}
                        botId={botId}
                        chat={chat}
                        title={words.name(chat)}
                        at={chat.at}
                        line={chat.last ? words.line(chat.last) : null}
                      />
                    ))}
                  </ListGroup>
                </div>
              ) : null}
              {query.hasNextPage ? (
                <div className="flex justify-center">
                  <Button
                    onClick={() => void query.fetchNextPage()}
                    busy={query.isFetchingNextPage}
                  >
                    {t("messaging.chats.older")}
                  </Button>
                </div>
              ) : null}
              {closed.length > 0 ? (
                <div data-closed className="flex gap-3 px-1 text-footnote text-pretty text-ink-2">
                  <Lock aria-hidden className="mt-0.5 size-4 shrink-0" strokeWidth={2} />
                  <div>
                    {closed.map((each) => (
                      <p key={each[0]}>{words.closed(each)}</p>
                    ))}
                    <p>{t("messaging.chats.closedWhy")}</p>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </div>
      )}
    </BotSubpage>
  );
}

function ChatRow({
  botId,
  chat,
  title,
  at,
  line,
}: {
  botId: string;
  chat: Pick<ChannelPeer, "id" | "platform">;
  title: string;
  at: number | null;
  line: ReactNode;
}) {
  const when = useWhen();
  const Icon = platformIcon(chat.platform);
  return (
    <LinkRow
      to="/bots/$botId/conversations/$chatId"
      params={{ botId, chatId: chat.id }}
      icon={
        <Tile>
          <Icon />
        </Tile>
      }
      title={title}
      subtitle={
        <>
          {platformName(chat.platform)}
          {line ? <> · {line}</> : null}
        </>
      }
      detail={at === null ? undefined : when.day(at)}
    />
  );
}

/** The conversations that hold the words, each with its newest passage. */
function Found({ botId, view: { found, words, name } }: { botId: string; view: Chats }) {
  const { t } = useTranslation();
  if (found.isPending) return <ListSkeleton rows={3} />;
  if (found.isError)
    return (
      <LoadError
        message={t("messaging.chats.searchFailed", { name })}
        onRetry={() => void found.refetch()}
      />
    );
  const { found: hits } = found.data;
  if (hits.length === 0)
    return (
      <div role="status">
        <EmptyState id="conversations-none">{t("messaging.chats.noMatch")}</EmptyState>
      </div>
    );
  return (
    <div id="conversations-found">
      <ListGroup>
        {hits.map(({ chat, parts, at }) => (
          <ChatRow
            key={chat.id}
            botId={botId}
            chat={chat}
            title={words.name(chat)}
            at={at}
            line={<MarkedWords parts={parts} />}
          />
        ))}
      </ListGroup>
    </div>
  );
}
