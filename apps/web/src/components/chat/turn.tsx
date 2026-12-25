import type { AskAnswer } from "@novogent/api/schemas/chat";
import { siteOf, turnChanges, untilTime, type Receipt, type TimelineEntry } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { ExternalLink, Moon } from "lucide-react";
import { memo, useMemo, type ReactNode } from "react";

import { ConnectCard } from "@/components/connections/connect-card";

import { AnsweredAsk, answeredHere, AskCard, AskReceipt } from "./ask-card";
import { BackupLine } from "./backup-line";
import { botBubble } from "./bubbles";
import { ChangeCard } from "./change-card";
import { EventLine } from "./event-line";
import { Markdown } from "./markdown";
import { MemoryLines } from "./memory-line";
import { ReplyActions } from "./message";
import { PlanCard } from "./plan-card";
import { ReplyFiles } from "./reply-files";
import { ChangeRestore } from "./restore";
import { ReplyTo } from "./teammate";
import { WithoutLines } from "./without-line";
import { WorkLine } from "./work-line";

type Turn = Extract<TimelineEntry, { kind: "turn" }>;

export interface TurnContext {
  botId: string;
  /** The topic the turn is in, null in the Bot Chat; absent in a group. */
  topic?: string | null;
  hue: number;
  botName: string;
  receipts: Record<string, Receipt>;
  /** The kept record of each answer given here, by ask id: what takes it back. */
  kept?: Record<string, string>;
  onRespond: (askId: string, answer: AskAnswer, receipt: Receipt) => Promise<boolean | void>;
  onStopAsking?: () => void;
  onReact: (reaction: string | null, rowId: number) => Promise<void>;
  /** Puts the reply at the top of the message box as a quote. */
  onQuote?: (text: string) => void;
  /** Opens the Bot's model picker; absent where the reader may not change the model. */
  onModel?: () => void;
  /** More actions under a finished reply (Read aloud), given the reply's id and words. */
  replyActions?: (reply: { id: string; text: string }) => ReactNode;
  /** The line over the message box says that the Bot's memory is silent. */
  memorySaid?: boolean;
}

/** Whether a turn has ended with words, so its reply carries the row of actions under it. */
export const finishedReply = (turn: Turn): boolean =>
  !turn.live && turn.groups.some((group) => group.kind === "text");

/**
 * One reply of the Bot: work lines, paragraphs, asks where they were asked, plan and links.
 * `latest` marks the thread's newest finished reply, whose actions stay in view.
 */
export const TurnView = memo(function TurnView({
  turn,
  ctx,
  latest,
}: {
  turn: Turn;
  ctx: TurnContext;
  latest: boolean;
}) {
  const { t, i18n } = useTranslation();
  const lastText = turn.groups.findLast((group) => group.kind === "text");
  const replyText = turn.groups
    .flatMap((group) => (group.kind === "text" ? [group.text] : []))
    .join("\n\n");
  const changes = useMemo(() => turnChanges(turn.groups), [turn.groups]);
  return (
    <article
      aria-busy={turn.live || undefined}
      data-entry={turn.id}
      data-row={lastText?.kind === "text" ? (lastText.rowId ?? undefined) : undefined}
      className="group/reply animate-rise flex flex-col gap-3"
    >
      {turn.to ? <ReplyTo botId={turn.to} /> : null}
      {turn.without ? (
        <WithoutLines
          parts={turn.without}
          botId={ctx.botId}
          botName={ctx.botName}
          memorySaid={ctx.memorySaid === true}
        />
      ) : null}
      {turn.plan && turn.plan.length > 0 ? <PlanCard items={turn.plan} /> : null}
      {turn.groups.map((group) => {
        switch (group.kind) {
          case "work":
            return (
              <WorkLine
                key={group.id}
                group={group}
                botId={ctx.botId}
                hue={ctx.hue}
                botName={ctx.botName}
              />
            );
          case "text":
            return (
              <div
                key={group.id}
                data-find={group.id}
                data-reply-card
                className={cn("relative", botBubble, group.streaming && "chat-streaming")}
              >
                {group.text ? <Markdown text={group.text} at={turn.endedAt} /> : null}
                {group.streaming ? (
                  <span
                    aria-hidden
                    className="ms-1 inline-block size-[0.5em] animate-pulse rounded-full bg-accent align-middle"
                  />
                ) : null}
                {group.files?.length ? (
                  <ReplyFiles files={group.files} botId={ctx.botId} botName={ctx.botName} />
                ) : null}
              </div>
            );
          case "event":
            return <EventLine key={group.id} event={group} botId={ctx.botId} />;
          case "repeat":
            return (
              <p key={group.id} data-event="repeat" className="px-1 text-footnote text-ink-2">
                {t("chat.repeated", { name: ctx.botName, count: group.tries })}
              </p>
            );
          case "connection":
            return (
              <ConnectCard
                key={group.id}
                botId={ctx.botId}
                name={ctx.botName}
                hue={ctx.hue}
                operation={group.operation}
              />
            );
          case "ask": {
            const receipt = ctx.receipts[group.id];
            if (group.open && !receipt) {
              return (
                <AskCard
                  key={group.id}
                  ask={group.ask}
                  botId={ctx.botId}
                  hue={ctx.hue}
                  botName={ctx.botName}
                  topic={ctx.topic}
                  onRespond={(answer, given) => ctx.onRespond(group.id, answer, given)}
                  {...(ctx.onStopAsking ? { onStopAsking: ctx.onStopAsking } : {})}
                />
              );
            }
            if (!receipt) return null;
            return answeredHere(receipt) ? (
              <AnsweredAsk
                key={group.id}
                ask={group.ask}
                receipt={receipt}
                answer={ctx.kept?.[group.id]}
                botId={ctx.botId}
                hue={ctx.hue}
                botName={ctx.botName}
              />
            ) : (
              <AskReceipt key={group.id} ask={group.ask} receipt={receipt} />
            );
          }
        }
      })}
      {changes ? (
        <ChangeCard changes={changes} {...(turn.live ? {} : { replyId: turn.id })} />
      ) : turn.live ? null : (
        // A reply read back from the history carries no changes; its snapshot still restores them.
        <ChangeRestore replyId={turn.id} bare />
      )}
      {turn.status ? (
        <p role="status" className="flex items-center gap-2 text-subhead text-ink-2">
          {turn.status.kind === "waiting" ? <Moon aria-hidden className="size-4" /> : null}
          <span className={turn.status.kind === "summarizing" ? "text-shimmer" : undefined}>
            {turn.status.kind === "summarizing"
              ? t("chat.status.summarizing")
              : turn.status.kind === "summarized"
                ? t("chat.status.summarized")
                : turn.status.kind === "waiting" && turn.status.until
                  ? t(turn.status.limit ? "chat.status.waitingLimit" : "chat.status.waitingBusy", {
                      time: untilTime(turn.status.until, Date.now(), i18n.language),
                    })
                  : turn.status.text}
          </span>
        </p>
      ) : null}
      {turn.links.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {turn.links.map((link) => (
            <a
              key={link.url}
              href={link.url}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="pressable inline-flex min-h-11 max-w-full items-center gap-2 rounded-xl bg-fill-1 px-4 text-subhead"
            >
              <ExternalLink aria-hidden className="size-4 shrink-0 text-accent" />
              <span className="truncate">
                {link.label ?? t("chat.openLink", { site: siteOf(link.url) ?? link.url })}
              </span>
            </a>
          ))}
        </div>
      ) : null}
      {turn.backup && (turn.live ? !turn.status : lastText) ? (
        <BackupLine
          backup={turn.backup}
          live={turn.live}
          botName={ctx.botName}
          onModel={ctx.onModel}
        />
      ) : null}
      {turn.live ? null : <MemoryLines replyId={turn.id} botName={ctx.botName} />}
      {!turn.live && lastText?.kind === "text" ? (
        <ReplyActions
          text={replyText}
          botName={ctx.botName}
          rowId={lastText.rowId}
          reactions={lastText.reactions}
          at={turn.endedAt}
          latest={latest}
          onReact={ctx.onReact}
          {...(ctx.onQuote ? { onQuote: () => ctx.onQuote?.(replyText) } : {})}
          extra={ctx.replyActions?.({ id: turn.id, text: replyText })}
        />
      ) : null}
    </article>
  );
});
