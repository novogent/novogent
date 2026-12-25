import type { AskAnswer } from "@novogent/api/schemas/chat";
import {
  parseMarkdown,
  plainText,
  type Receipt,
  siteOf,
  type TimelineEntry,
  turnChanges,
  untilTime,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Icon } from "@novogent/ui-native/components/icon";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Text } from "@novogent/ui-native/components/text";
import { ExternalLink, Moon } from "lucide-react-native";
import { memo, type ReactNode, useMemo, useState } from "react";
import { Pressable as Held, View } from "react-native";

import { ConnectCard } from "@/components/connections/connect-card";
import { openLink } from "@/lib/browser";
import { useSession } from "@/lib/session";

import { AnsweredAsk, answeredHere, AskCard, AskReceipt } from "./ask-card";
import { botBubble } from "./bubbles";
import { ChangeCard } from "./change-card";
import { EventLine } from "./event-line";
import { Markdown } from "./markdown";
import { ReplyActions } from "./message";
import { PlanCard } from "./plan-card";
import { type Asking, type QuoteSource, SelectWords } from "./quotes";
import { ReplyFiles } from "./reply-files";
import { ChangeRestore } from "./restore";
import { ReplyTo } from "./teammate";
import { WorkLine } from "./work-line";

type Turn = Extract<TimelineEntry, { kind: "turn" }>;
type Words = Extract<Turn["groups"][number], { kind: "text" }>;

export interface TurnContext {
  botId: string;
  hue: number;
  botName: string;
  receipts: Record<string, Receipt>;
  /** The kept record of each answer given here, by ask id: what takes it back. */
  kept?: Record<string, string>;
  onRespond: (askId: string, answer: AskAnswer, receipt: Receipt) => Promise<boolean | void>;
  onStopAsking?: () => void;
  onReact: (reaction: string | null, rowId: number) => Promise<void>;
  /** Puts the reply, or the words picked in it, into the message box as a quote. */
  onQuote?: (text: string, from?: QuoteSource) => void;
  /** Asks about words picked in a reply beside the running work. */
  asking?: Asking;
  /** More actions under a finished reply (Read aloud), given the reply's id and words. */
  replyActions?: (reply: { id: string; text: string }) => ReactNode;
}

/** Whether a turn has ended with words, so its reply carries the row of actions under it. */
export const finishedReply = (turn: Turn): boolean =>
  !turn.live && turn.groups.some((group) => group.kind === "text");

/** One paragraph run of a reply; a held press opens its words to pick from. */
function ReplyWords({ group, at, ctx }: { group: Words; at: number | null; ctx: TurnContext }) {
  const { t } = useTranslation();
  const [picking, setPicking] = useState(false);
  const { onQuote } = ctx;
  return (
    <Held
      testID="reply"
      // The words, links and code inside stay the screen reader's own stops.
      accessible={false}
      onLongPress={onQuote && !group.streaming ? () => setPicking(true) : undefined}
      accessibilityActions={
        onQuote ? [{ name: "longpress", label: t("phone.chat.select") }] : undefined
      }
      className={botBubble}
    >
      {group.text ? <Markdown text={group.text} at={at} /> : null}
      {group.streaming ? <View className="mt-1.5 size-2 rounded-full bg-accent" /> : null}
      {group.files?.length ? (
        <ReplyFiles files={group.files} botId={ctx.botId} botName={ctx.botName} />
      ) : null}
      {onQuote && picking ? (
        <SelectWords
          id={group.id}
          text={plainText(parseMarkdown(group.text))}
          open
          onClose={() => setPicking(false)}
          onQuote={onQuote}
          {...(ctx.asking ? { asking: ctx.asking } : {})}
        />
      ) : null}
    </Held>
  );
}

/** One reply of the Bot: work lines, paragraphs, asks where they were asked, plan and links. */
export const TurnView = memo(function TurnView({
  turn,
  ctx,
}: {
  turn: Turn;
  ctx: TurnContext;
  /** The thread's newest finished reply. A phone shows every reply's actions, so nothing differs. */
  latest: boolean;
}) {
  const { t, i18n } = useTranslation();
  const { workspace } = useSession();
  const lastText = turn.groups.findLast((group) => group.kind === "text");
  const replyText = turn.groups
    .flatMap((group) => (group.kind === "text" ? [group.text] : []))
    .join("\n\n");
  const changes = useMemo(() => turnChanges(turn.groups), [turn.groups]);
  const { status } = turn;
  return (
    <View testID="message-bot" accessibilityState={{ busy: turn.live }} className="gap-3">
      {turn.to ? <ReplyTo botId={turn.to} /> : null}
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
            return <ReplyWords key={group.id} group={group} at={turn.endedAt} ctx={ctx} />;
          case "event":
            return <EventLine key={group.id} event={group} botId={ctx.botId} />;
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
            if (group.open && !receipt)
              return (
                <AskCard
                  key={group.id}
                  ask={group.ask}
                  botId={ctx.botId}
                  hue={ctx.hue}
                  botName={ctx.botName}
                  onRespond={(answer, given) => ctx.onRespond(group.id, answer, given)}
                  {...(ctx.onStopAsking ? { onStopAsking: ctx.onStopAsking } : {})}
                />
              );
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
      {status ? (
        <View className="flex-row items-center gap-2">
          {status.kind === "waiting" ? <Icon icon={Moon} size={16} tone="ink-2" /> : null}
          <Text size="subhead" tone="ink-2" accessibilityLiveRegion="polite" className="shrink">
            {status.kind === "summarizing"
              ? t("chat.status.summarizing")
              : status.kind === "summarized"
                ? t("chat.status.summarized")
                : status.kind === "waiting" && status.until
                  ? t(status.limit ? "chat.status.waitingLimit" : "chat.status.waitingBusy", {
                      time: untilTime(status.until, Date.now(), i18n.language),
                    })
                  : status.text}
          </Text>
        </View>
      ) : null}
      {turn.links.length > 0 ? (
        <View className="flex-row flex-wrap gap-2">
          {turn.links.map((link) => (
            <Pressable
              key={link.url}
              accessibilityRole="link"
              onPress={() => void openLink(link.url, workspace.origin)}
              className="min-h-11 max-w-full flex-row items-center gap-2 rounded-xl bg-fill-1 px-4"
            >
              <Icon icon={ExternalLink} size={16} />
              <Text size="subhead" numberOfLines={1} className="shrink">
                {link.label ?? t("chat.openLink", { site: siteOf(link.url) ?? link.url })}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {!turn.live && lastText?.kind === "text" ? (
        <ReplyActions
          text={replyText}
          botName={ctx.botName}
          rowId={lastText.rowId}
          reactions={lastText.reactions}
          at={turn.endedAt}
          onReact={ctx.onReact}
          {...(ctx.onQuote ? { onQuote: () => ctx.onQuote?.(replyText) } : {})}
          extra={ctx.replyActions?.({ id: turn.id, text: replyText })}
        />
      ) : null}
    </View>
  );
});
