import { personId } from "@novogent/api/schemas/person";
import { timeHeader, type PausedRound, type RoomEntry } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Spinner } from "@novogent/ui/components/spinner";
import { AlertCircle, CalendarClock, Play, RotateCw } from "lucide-react";
import { memo, useMemo } from "react";

import { Markdown } from "@/components/chat/markdown";
import { MentionText, Mentions } from "@/components/chat/mention";
import { ErrorNote, QuietNote } from "@/components/chat/notes";
import { PersonBubble } from "@/components/chat/bubbles";
import {
  BotSpeaker,
  PersonSpeaker,
  usePeoplePictures,
  useReaderMark,
} from "@/components/chat/speaker";
import { finishedReply, TurnView, type TurnContext } from "@/components/chat/turn";

import type { MemberView } from "./members";
import { useJoinNames } from "./members";
import { MessageFiles, PendingFiles } from "./message-files";

type Section = Extract<RoomEntry, { kind: "section" }>;
type NoteEntry = Extract<RoomEntry, { kind: "note" }>;

const noReceipts = {};
const nothing = async () => undefined;

/**
 * One speaker's run of replies: a 24 px face and the name, then each reply.
 * `latestReply` is the room's newest finished reply, whose actions stay in view.
 */
const SpeakerSection = memo(function SpeakerSection({
  section,
  member,
  latestReply,
  onQuote,
}: {
  section: Section;
  member: MemberView | undefined;
  latestReply: string | undefined;
  onQuote: (text: string) => void;
}) {
  const { t } = useTranslation();
  const hue = member?.hue ?? 0;
  const name = member?.name ?? t("groups.notes.someone");
  const ctx = useMemo<TurnContext>(
    () => ({
      botId: section.botId,
      hue,
      botName: name,
      receipts: noReceipts,
      onRespond: nothing,
      onReact: nothing,
      onQuote,
    }),
    [section.botId, hue, name, onQuote],
  );
  return (
    <section data-speaker={section.botId} aria-label={name} className="flex flex-col gap-3">
      <BotSpeaker
        botId={section.botId}
        hue={hue}
        name={name}
        live={section.live}
        at={section.turns[0]?.startedAt ?? null}
      />
      {section.turns.map((turn) => (
        <TurnView key={turn.id} turn={turn} ctx={ctx} latest={turn.id === latestReply} />
      ))}
    </section>
  );
});

function NoteLine({
  entry,
  members,
  paused,
  onContinue,
  continuing,
}: {
  entry: NoteEntry;
  members: readonly MemberView[];
  paused: PausedRound | null;
  onContinue: (discussion: string) => void;
  continuing: boolean;
}) {
  const { t } = useTranslation();
  const joinNames = useJoinNames();
  const nameOf = (id: string | undefined) =>
    members.find((member) => member.id === id)?.name ?? t("groups.notes.someone");
  const { note } = entry;
  switch (note.note) {
    case "stopped":
      return <QuietNote>{t("groups.notes.stopped")}</QuietNote>;
    case "renamed":
      return <QuietNote>{t("groups.notes.renamed", { name: note.name ?? "" })}</QuietNote>;
    case "members": {
      const joined = joinNames((note.botIds ?? []).map(nameOf));
      const left = joinNames((note.leftIds ?? []).map(nameOf));
      if (!joined && !left) return null;
      return (
        <div data-note="members">
          <QuietNote>
            {joined && left
              ? t("groups.notes.swapped", { joined, left })
              : joined
                ? t("groups.notes.joined", { names: joined })
                : t("groups.notes.left", { names: left })}
          </QuietNote>
        </div>
      );
    }
    case "assigned":
      return (
        <div data-note="assigned" data-bots={(note.botIds ?? []).join(" ")}>
          <QuietNote>
            {note.botId
              ? t("groups.notes.assignedBy", {
                  lead: nameOf(note.botId),
                  names: joinNames((note.botIds ?? []).map(nameOf)),
                })
              : t("groups.notes.assigned", { names: joinNames((note.botIds ?? []).map(nameOf)) })}
          </QuietNote>
        </div>
      );
    case "unavailable":
      return <QuietNote>{t("groups.notes.unavailable", { name: nameOf(note.botId) })}</QuietNote>;
    case "failed":
      return (
        <ErrorNote
          text={t("groups.notes.failed", { name: nameOf(note.botId) })}
          {...(note.detail
            ? { detail: t("groups.notes.failedDetail", { message: note.detail }) }
            : {})}
        />
      );
    case "paused": {
      const open = paused?.id === note.id;
      return (
        <div data-note="paused" className="flex flex-col items-center gap-2 text-center">
          <p className="text-footnote text-ink-2">
            {t("groups.notes.paused", { count: entry.count ?? 0 })}
          </p>
          {open ? (
            <>
              <p className="max-w-96 text-caption text-ink-2">{t("groups.notes.pausedHint")}</p>
              {paused.canContinue ? (
                <Button
                  id="group-continue"
                  busy={continuing}
                  icon={<Play aria-hidden />}
                  onClick={() => onContinue(paused.discussion)}
                >
                  {t("groups.notes.continue")}
                </Button>
              ) : null}
            </>
          ) : null}
        </div>
      );
    }
    case "continued":
      return null;
  }
}

/** A time header between exchanges: the day in bold, then the clock. */
function RoomTime({ at, now, language }: { at: number; now: number; language: string }) {
  const { t } = useTranslation();
  const { day, time } = timeHeader(at, now, language, {
    today: t("chat.today"),
    yesterday: t("chat.yesterday"),
  });
  return (
    <time
      dateTime={new Date(at).toISOString()}
      className="block text-center text-caption text-ink-2"
    >
      <strong className="font-semibold">{day}</strong> {time}
    </time>
  );
}

/** The group's conversation, oldest first. */
export const RoomThread = memo(function RoomThread({
  groupId,
  entries,
  members,
  mentions,
  paused,
  onContinue,
  continuing,
  onQuote,
  onRetrySend,
  onTakeBack,
  hasEarlier,
  loadingEarlier,
  onEarlier,
}: {
  groupId: string;
  entries: RoomEntry[];
  /** Everyone who speaks in it, Bots no longer in the group included. */
  members: readonly MemberView[];
  mentions: readonly MemberView[];
  paused: PausedRound | null;
  onContinue: (discussion: string) => void;
  continuing: boolean;
  /** Puts words of a reply at the top of the message box as a quote. */
  onQuote: (text: string) => void;
  onRetrySend: (pendingId: string) => void;
  onTakeBack: (pendingId: string) => void;
  hasEarlier: boolean;
  loadingEarlier: boolean;
  onEarlier: () => void;
}) {
  const { t, i18n } = useTranslation();
  const self = useReaderMark();
  const pictures = usePeoplePictures(
    entries.some((entry) => entry.kind === "person" && entry.from),
  );
  const writerOf = (entry: RoomEntry | undefined) =>
    entry?.kind === "person" ? (entry.from?.id ?? self.id) : null;
  const now = Date.now();
  const latestReply = entries
    .flatMap((entry) => (entry.kind === "section" ? entry.turns : []))
    .findLast(finishedReply)?.id;
  return (
    <Mentions.Provider value={mentions}>
      <div className="flex flex-col gap-6">
        {hasEarlier ? (
          <div className="flex justify-center">
            <Button id="group-earlier" onClick={onEarlier} busy={loadingEarlier}>
              {t(loadingEarlier ? "chat.loadingEarlier" : "chat.earlier")}
            </Button>
          </div>
        ) : null}
        {entries.map((entry, index) => {
          switch (entry.kind) {
            case "time":
              return <RoomTime key={entry.id} at={entry.at} now={now} language={i18n.language} />;
            case "person": {
              const from = entry.from?.id === self.id ? null : entry.from;
              return (
                <div key={entry.id} data-role="user" className="flex flex-col items-end gap-1.5">
                  {writerOf(entries[index - 1]) === writerOf(entry) ? null : (
                    <PersonSpeaker
                      name={from ? from.name : self.name}
                      picture={from ? (pictures.get(personId(from.id)) ?? null) : self.picture}
                    />
                  )}
                  {entry.files ? (
                    <MessageFiles
                      groupId={groupId}
                      messageId={entry.files.messageId}
                      files={entry.files.list}
                    />
                  ) : entry.pendingFiles ? (
                    <PendingFiles files={entry.pendingFiles} />
                  ) : null}
                  {entry.text ? (
                    <PersonBubble
                      waiting={entry.pending === "sending"}
                      failed={entry.pending === "failed"}
                    >
                      <MentionText text={entry.text} />
                    </PersonBubble>
                  ) : null}
                  {entry.pending === "sending" ? (
                    <span className="inline-flex items-center gap-1 text-caption text-ink-2">
                      <Spinner className="size-3" />
                      {t("chat.sending")}
                    </span>
                  ) : entry.pending === "failed" && entry.pendingId ? (
                    <span className="flex items-center gap-1 text-caption">
                      <AlertCircle aria-hidden className="size-3.5 text-danger" />
                      <span className="text-danger">{t("chat.notSent")}</span>
                      <Button
                        variant="accent"
                        size="sm"
                        icon={<RotateCw aria-hidden />}
                        onClick={() => onRetrySend(entry.pendingId ?? "")}
                      >
                        {t("chat.sendAgain")}
                      </Button>
                      <Button
                        variant="quiet"
                        size="sm"
                        onClick={() => onTakeBack(entry.pendingId ?? "")}
                      >
                        {t("chat.editUnsent")}
                      </Button>
                    </span>
                  ) : null}
                  {entry.audienceChanged ? (
                    <p role="alert" className="text-end text-caption text-ink-2">
                      {t("groups.people.changed")}
                    </p>
                  ) : null}
                </div>
              );
            }
            case "routine":
              return (
                <article
                  key={entry.id}
                  className="flex flex-col gap-2 rounded-xl bg-fill-1 px-4 py-3"
                >
                  <p className="flex items-center gap-2 text-footnote font-medium text-ink-2">
                    <CalendarClock aria-hidden className="size-4" />
                    {entry.name
                      ? t("groups.notes.routine", { name: entry.name })
                      : t("groups.notes.routineUnnamed")}
                  </p>
                  <Markdown text={entry.text} at={entry.at} />
                </article>
              );
            case "section":
              return (
                <SpeakerSection
                  key={entry.id}
                  section={entry}
                  member={members.find((member) => member.id === entry.botId)}
                  latestReply={latestReply}
                  onQuote={onQuote}
                />
              );
            case "note":
              return (
                <NoteLine
                  key={entry.id}
                  entry={entry}
                  members={members}
                  paused={paused}
                  onContinue={onContinue}
                  continuing={continuing}
                />
              );
          }
        })}
      </div>
    </Mentions.Provider>
  );
});
