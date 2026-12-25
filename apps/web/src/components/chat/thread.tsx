import { bySomeoneElse, timeHeader, type Reader, type TimelineEntry } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Link } from "@tanstack/react-router";
import {
  AlarmClock,
  Brain,
  Hourglass,
  ListTree,
  Play,
  SquareTerminal,
  Undo2,
  Users,
} from "lucide-react";
import { memo } from "react";

import { useBotRights } from "@/components/bot-page/rights";
import { DecisionMadeLine } from "@/components/company/decisions";

import { HelpersBack } from "./helpers";
import { MailCameLine } from "./mail-came";
import { UserMessage } from "./message";
import { FailedLine, StoppedLine } from "./notes";
import { RestoreLine } from "./restore";
import { RoutineResult } from "./routine-result";
import { OfferAnswerLine } from "./offer-card";
import { ScanEndLine } from "./scan-card";
import { SecretAnswerLine } from "./secret-card";
import { BotSpeaker, usePeoplePictures, useReaderMark } from "./speaker";
import { TakeMark } from "./taking";
import { BoardEvents, TeammateMessage } from "./teammate";
import { finishedReply, TurnView, type TurnContext } from "./turn";

type User = Extract<TimelineEntry, { kind: "user" }>;

/** Who wrote a message, as a run of messages is told apart: the reader, or the other's id or name. */
function writerKey(entry: TimelineEntry | undefined, reader: Reader | null): string | null {
  if (entry?.kind !== "user") return null;
  if (!bySomeoneElse(entry.author, reader)) return "reader";
  return entry.author?.id ?? entry.author?.name ?? "someone";
}

/** What the Bot just learned; it opens the Bot's memory for an owner, who alone may read all of it. */
function LearnedLine({ botId, text }: { botId: string; text: string }) {
  const { t } = useTranslation();
  const opens = useBotRights(botId).may("owner");
  const line =
    "flex max-w-full min-w-0 items-center gap-2 rounded-full px-3 py-1 text-footnote text-ink-2";
  const words = (
    <>
      <Brain aria-hidden className="size-3.5 flex-none text-accent" />
      <span className="flex-none font-medium">{t("chat.learned")}</span>
      <span className="min-w-0 truncate" title={text}>
        {text}
      </span>
    </>
  );
  return (
    <p className="flex justify-center">
      {opens ? (
        <Link
          to="/bots/$botId/memory"
          params={{ botId }}
          data-learned
          className={`${line} transition-colors duration-100 hover:bg-fill-1 hover:text-ink`}
        >
          {words}
        </Link>
      ) : (
        <span data-learned className={line}>
          {words}
        </span>
      )}
    </p>
  );
}

/** Whether a Bot's reply in the run of replies that starts at `at` is still being written. */
function liveRun(entries: TimelineEntry[], at: number): boolean {
  for (let index = at; index < entries.length; index++) {
    const entry = entries[index];
    if (entry?.kind !== "turn") return false;
    if (entry.live) return true;
  }
  return false;
}

export interface ThreadProps {
  entries: TimelineEntry[];
  ctx: TurnContext;
  /** The newest stored message of the person, the one that can be edited. */
  editableRow: number | null;
  /** The person reading: another person's message shows their name and cannot be edited. */
  reader: Reader | null;
  /** While a message is edited: entries after it dim, as the edit would drop them. */
  editingRow: number | null;
  onEdit: (entry: User) => void;
  onRetry: (pendingId: string) => void;
  onTakeBack: (pendingId: string) => void;
  /** Edits a queued message of the reader, or sends it into the reply now. */
  onQueued: (pendingId: string, change: "edit" | "now") => void;
  /** Entries before this index are not drawn (a long chat draws a window near its end). */
  from: number;
  /** More is above: entries outside the window, or older pages. */
  hasEarlier: boolean;
  loadingEarlier: boolean;
  onEarlier: () => void;
  /** Ids of the person's messages said on a call. */
  spoken?: Set<string>;
}

/**
 * The conversation, oldest first: time headers, the person's messages, teammates' messages, what
 * woke the Bot, routine results as cards (with the Bot's review inside), and the Bot's turns. A run of one speaker's messages opens with their name and face,
 * as in a group.
 */
export const Thread = memo(function Thread({
  entries,
  ctx,
  editableRow,
  reader,
  editingRow,
  onEdit,
  onRetry,
  onTakeBack,
  onQueued,
  from,
  hasEarlier,
  loadingEarlier,
  onEarlier,
  spoken,
}: ThreadProps) {
  const { t, i18n } = useTranslation();
  const editingAt =
    editingRow === null
      ? -1
      : entries.findIndex((entry) => entry.kind === "user" && entry.rowId === editingRow);
  const now = Date.now();
  const self = useReaderMark();
  const pictures = usePeoplePictures(
    entries.some((entry) => entry.kind === "user" && bySomeoneElse(entry.author, reader)),
  );
  const latestReply = entries.findLast(
    (entry) => entry.kind === "turn" && finishedReply(entry),
  )?.id;
  return (
    <div className="flex flex-col gap-6">
      {hasEarlier ? (
        <Button onClick={onEarlier} busy={loadingEarlier} className="mx-auto">
          {loadingEarlier ? t("chat.loadingEarlier") : t("chat.earlier")}
        </Button>
      ) : null}
      {entries.slice(from).map((entry, offset) => {
        const index = from + offset;
        const dimmed = editingAt !== -1 && index > editingAt;
        const before = index > from ? entries[index - 1] : undefined;
        switch (entry.kind) {
          case "time": {
            const { day, time } = timeHeader(entry.at, now, i18n.language, {
              today: t("chat.today"),
              yesterday: t("chat.yesterday"),
            });
            return (
              <p key={entry.id} className="text-center text-caption text-ink-2">
                <span className="font-semibold">{day}</span> {time}
              </p>
            );
          }
          case "user": {
            const other = bySomeoneElse(entry.author, reader);
            const opens = writerKey(before, reader) !== writerKey(entry, reader);
            const writer = other
              ? {
                  name: entry.author?.name ?? "",
                  picture: (entry.author?.id && pictures.get(entry.author.id)) || null,
                }
              : { name: self.name || reader?.name || "", picture: self.picture };
            return (
              <TakeMark key={entry.id} id={entry.id}>
                <UserMessage
                  entry={entry}
                  botId={ctx.botId}
                  botName={ctx.botName}
                  {...(opens ? { writer } : {})}
                  other={other}
                  editable={
                    !other && !entry.pending && entry.rowId !== null && entry.rowId === editableRow
                  }
                  dimmed={dimmed}
                  onEdit={onEdit}
                  onRetry={onRetry}
                  onTakeBack={onTakeBack}
                  onQueued={onQueued}
                  spoken={spoken?.has(entry.id) ?? false}
                />
              </TakeMark>
            );
          }
          case "teammate":
            return <TeammateMessage key={entry.id} entry={entry} dimmed={dimmed} />;
          case "wake":
            if (entry.origin === "board")
              return <BoardEvents key={entry.id} entry={entry} dimmed={dimmed} />;
            if (entry.origin === "decision" && entry.decision)
              return (
                <div key={entry.id} className={dimmed ? "opacity-40" : undefined}>
                  <DecisionMadeLine decisionId={entry.decision} />
                </div>
              );
            if (entry.origin === "secret")
              return entry.secret ? (
                <SecretAnswerLine
                  key={entry.id}
                  answer={entry.secret}
                  by={entry.by?.name}
                  dimmed={dimmed}
                />
              ) : null;
            if (entry.origin === "scan")
              return entry.scan ? (
                <ScanEndLine key={entry.id} end={entry.scan} by={entry.by?.name} dimmed={dimmed} />
              ) : null;
            if (entry.origin === "settings")
              return entry.offer ? (
                <OfferAnswerLine
                  key={entry.id}
                  answer={entry.offer}
                  by={entry.by?.name}
                  dimmed={dimmed}
                />
              ) : null;
            if (entry.origin === "helpers" && entry.helpers?.length)
              return (
                <HelpersBack
                  key={entry.id}
                  botId={ctx.botId}
                  topic={ctx.topic ?? null}
                  botName={ctx.botName}
                  helpers={entry.helpers}
                  dimmed={dimmed}
                />
              );
            if (entry.mail)
              return <MailCameLine key={entry.id} mail={entry.mail} dimmed={dimmed} />;
            return (
              <p
                key={entry.id}
                className={`flex items-center justify-center gap-2 text-footnote text-ink-2 ${dimmed ? "opacity-40" : ""}`}
              >
                {entry.origin === "helpers" ? (
                  <Users aria-hidden className="size-3.5" />
                ) : entry.origin === "command" ? (
                  <SquareTerminal aria-hidden className="size-3.5" />
                ) : entry.origin === "routine" ? (
                  <AlarmClock aria-hidden className="size-3.5" />
                ) : entry.origin === "wait" ? (
                  <Hourglass aria-hidden className="size-3.5" />
                ) : entry.origin === "plan" ? (
                  <ListTree aria-hidden className="size-3.5" />
                ) : entry.origin === "carry" ? (
                  <Play aria-hidden className="size-3.5" />
                ) : (
                  <Undo2 aria-hidden className="size-3.5" />
                )}
                <span className="min-w-0 truncate" data-wake={entry.origin}>
                  {entry.origin === "routine" && entry.routine
                    ? t("chat.wake.routineNamed", { name: entry.routine })
                    : entry.wait
                      ? t(`chat.waits.end.${entry.wait.outcome}`, { label: entry.wait.label })
                      : entry.plan
                        ? t("chat.wake.planNamed", { ...entry.plan })
                        : t(`chat.wake.${entry.origin}`)}
                </span>
              </p>
            );
          case "routine": {
            const next = entries[index + 1];
            const review = entry.reviewed && next?.kind === "turn" ? next : undefined;
            return (
              <RoutineResult
                key={entry.id}
                entry={entry}
                review={review}
                ctx={ctx}
                latest={review !== undefined && review.id === latestReply}
                dimmed={dimmed}
              />
            );
          }
          case "learned":
            return <LearnedLine key={entry.id} botId={ctx.botId} text={entry.text} />;
          case "stopped":
            return <StoppedLine key={entry.id} />;
          case "failed":
            return <FailedLine key={entry.id} name={ctx.botName} failure={entry.failure} />;
          case "restore":
            return <RestoreLine key={entry.id} restore={entry.restore} />;
          case "compaction":
            return (
              <p
                key={entry.id}
                className="flex items-center gap-3 text-center text-footnote text-ink-2"
              >
                <span aria-hidden className="h-px flex-1 bg-line" />
                {entry.count !== undefined
                  ? t("chat.compactionCount", { count: entry.count })
                  : t("chat.compaction")}
                <span aria-hidden className="h-px flex-1 bg-line" />
              </p>
            );
          case "turn":
            // A review of a routine's result is drawn inside the result's card.
            if (before?.kind === "routine" && before.reviewed) return null;
            return (
              <TakeMark key={entry.id} id={entry.id}>
                <div
                  className={`flex flex-col gap-3 transition-opacity ${dimmed ? "opacity-40" : ""}`}
                >
                  {before?.kind === "turn" ? null : (
                    <BotSpeaker
                      botId={ctx.botId}
                      hue={ctx.hue}
                      name={ctx.botName}
                      live={liveRun(entries, index)}
                      at={entry.startedAt}
                    />
                  )}
                  <TurnView turn={entry} ctx={ctx} latest={entry.id === latestReply} />
                </div>
              </TakeMark>
            );
        }
      })}
    </div>
  );
});

export type { TurnContext };
