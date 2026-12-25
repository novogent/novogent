import type { ChannelMessage } from "@novogent/api/schemas/channel-chats";
import { platformName, timeHeader } from "@novogent/core";
import { useChannelChat } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { ArrowUpRight, Paperclip } from "lucide-react";
import { useRef } from "react";

import { BackButton } from "@/components/back-button";
import { botBubble } from "@/components/chat/bubbles";
import { LatestButton } from "@/components/chat/latest-button";
import { Markdown } from "@/components/chat/markdown";
import { WithoutMentions } from "@/components/chat/mention";
import { useFollowEnd } from "@/components/chat/use-follow-end";
import { platformIcon } from "@/components/messaging/glyph";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";

/**
 * One conversation a Bot has in a messaging app, drawn as a chat and only to read: the other side
 * at the end, the Bot at the start, and where the conversation runs in place of a message box.
 */
export function ChannelChatScreen({ botId, chatId }: { botId: string; chatId: string }) {
  const { t, i18n } = useTranslation();
  const { query, name, words, chat, rows, over } = useChannelChat(botId, chatId);
  const scroller = useRef<HTMLDivElement>(null);
  const follow = useFollowEnd(scroller);
  const shown = over ? null : chat;
  const title = shown ? words.name(shown) : t("messaging.chats.title");
  const Icon = platformIcon(shown?.platform ?? "");
  const now = Date.now();
  const days = { today: t("chat.today"), yesterday: t("chat.yesterday") };

  return (
    <div className="relative flex h-pane flex-col bg-bg">
      <header
        data-scrolled={follow.scrolled || undefined}
        className="island-top:title-bar relative z-10 shrink-0 scroll-edge"
      >
        <div className="mx-auto flex h-14 max-w-184 items-center gap-2 px-2 min-[900px]:h-(--ng-bar-h) min-[900px]:max-w-none sm:px-4">
          <BackButton fallback={{ to: "/bots/$botId/conversations", params: { botId } }} />
          {shown ? (
            <span
              aria-hidden
              className="grid size-8.5 shrink-0 place-items-center rounded-full bg-fill-1 text-ink"
            >
              <Icon className="size-4.5" strokeWidth={2} />
            </span>
          ) : null}
          <div className="min-w-0">
            <h1 className="truncate text-subhead font-semibold">{title}</h1>
            {shown ? (
              <p className="truncate text-caption text-ink-2">
                {t("messaging.chats.with", { platform: platformName(shown.platform), name })}
              </p>
            ) : null}
          </div>
        </div>
      </header>

      <div
        ref={scroller}
        id="conversation"
        role="log"
        aria-label={t("messaging.chats.messages")}
        tabIndex={0}
        onScroll={follow.onScroll}
        className="relative flex-1 overflow-y-auto overscroll-contain focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus-ring"
      >
        <div className="mx-auto max-w-(--ng-chat-w) px-4 pt-6 pb-10 sm:px-6">
          {over ? (
            <EmptyState
              id={over === "gone" ? "conversation-gone" : "conversation-refused"}
              title={over === "gone" ? t("messaging.chats.gone") : undefined}
            >
              {t(over === "gone" ? "messaging.chats.goneBody" : "messaging.chats.refused")}
            </EmptyState>
          ) : query.isPending ? (
            <ListSkeleton rows={4} />
          ) : !shown ? (
            <LoadError
              botId={botId}
              message={t("messaging.chats.readFailed", { name })}
              onRetry={() => void query.refetch()}
            />
          ) : (
            <div className="flex flex-col gap-2">
              {query.hasNextPage ? (
                <Button
                  onClick={() => void query.fetchNextPage()}
                  busy={query.isFetchingNextPage}
                  className="mx-auto mb-4"
                >
                  {t(query.isFetchingNextPage ? "chat.loadingEarlier" : "chat.earlier")}
                </Button>
              ) : null}
              {rows.map((row) => {
                if (row.kind === "message")
                  return (
                    <Message
                      key={row.id}
                      message={row.message}
                      opens={row.opens}
                      writer={row.message.from === "bot" ? name : (row.message.name ?? title)}
                      group={shown.group}
                    />
                  );
                const { day, time } = timeHeader(row.at, now, i18n.language, days);
                return (
                  <p key={row.id} className="py-3 text-center text-caption text-ink-2">
                    <span className="font-semibold">{day}</span> {time}
                  </p>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {shown ? (
        <div className="relative shrink-0 px-4 pb-[max(env(safe-area-inset-bottom),1.5rem)]">
          <div className="relative mx-auto max-w-(--ng-chat-w)">
            {follow.atEnd ? null : <LatestButton onClick={() => follow.toEnd(true)} />}
            <div
              id="conversation-where"
              className="card flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3"
            >
              <div className="min-w-48 flex-1 text-subhead text-pretty">
                <p>{words.where(shown)}</p>
                {shown.mine ? (
                  <p className="text-footnote text-ink-2">{t("messaging.chats.mine")}</p>
                ) : null}
              </div>
              {shown.link ? (
                <a
                  href={shown.link}
                  target="_blank"
                  rel="noreferrer"
                  className={cn(buttonVariants(), "shrink-0")}
                >
                  {t("messaging.chats.open", { platform: platformName(shown.platform) })}
                  <ArrowUpRight aria-hidden className="size-4" strokeWidth={2} />
                </a>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Message({
  message: { from, text, files },
  opens,
  writer,
  group,
}: {
  message: ChannelMessage;
  opens: boolean;
  writer: string;
  group: boolean;
}) {
  const theirs = from === "them";
  return (
    <div
      data-from={from}
      className={cn("flex flex-col gap-1", theirs ? "items-end" : "items-start", opens && "mt-3")}
    >
      <span className={opens && group ? "px-1 text-caption text-ink-2" : "sr-only"}>{writer}</span>
      {!text ? null : theirs ? (
        // Drawn as it was typed: a stranger's words become no link, card or mention here.
        <div className="bubble max-w-[min(80vw,36rem)] min-w-0 rounded-3xl rounded-ee-sm px-3.5 py-2.5 text-body break-words whitespace-pre-wrap select-text [unicode-bidi:plaintext]">
          {text}
        </div>
      ) : (
        <div className={cn(botBubble, "text-body break-words select-text")}>
          <WithoutMentions>
            <Markdown text={text} />
          </WithoutMentions>
        </div>
      )}
      {files.map((file, index) => (
        <span
          key={index}
          className="flex max-w-full items-center gap-1.5 rounded-xl bg-fill-1 px-3 py-2 text-footnote"
        >
          <Paperclip aria-hidden className="size-4 shrink-0 text-ink-2" strokeWidth={2} />
          <span className="truncate">{file}</span>
        </span>
      ))}
    </div>
  );
}
