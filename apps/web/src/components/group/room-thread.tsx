import { groupView } from "@novogent/api/schemas/group-id";
import { personId } from "@novogent/api/schemas/person";
import { timeHeader, type PausedRound, type RoomEntry, type RoomRow } from "@novogent/core";
import { useJoinNames, useRoomNoteWords, type MemberView } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Spinner } from "@novogent/ui/components/spinner";
import { AlertCircle, CalendarClock, Play, RotateCw } from "lucide-react";
import { memo, useMemo, type ReactNode } from "react";

import { Markdown } from "@/components/chat/markdown";
import { Mentions, NamedPeople } from "@/components/chat/mention";
import { MessageMenu, MessagePlaceContext } from "@/components/chat/message-menu";
import { ErrorNote, QuietNote } from "@/components/chat/notes";
import { PersonBubble } from "@/components/chat/bubbles";
import {
  BotSpeaker,
  PersonSpeaker,
  usePeoplePictures,
  useReaderMark,
} from "@/components/chat/speaker";
import { TakeMark } from "@/components/chat/taking";
import { finishedReply, TurnView, type TurnContext } from "@/components/chat/turn";

import { FoldRow, QuietLine } from "./fold-row";
import { MessageFiles, PendingFiles } from "./message-files";

type Section = Extract<RoomEntry, { kind: "section" }>;
type NoteEntry = Extract<RoomEntry, { kind: "note" }>;

const NOBODY: readonly { id: string; name: string }[] = [];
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
        <TakeMark key={turn.id} id={turn.id}>
          <TurnView turn={turn} ctx={ctx} latest={turn.id === latestReply} />
        </TakeMark>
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
  const words = useRoomNoteWords(members);
  const { note } = entry;
  const text = words(note, entry.count ?? 0);
  if (text === null) return null;
  switch (note.note) {
    case "members":
      return (
        <div data-note="members">
          <QuietNote>{text}</QuietNote>
        </div>
      );
    case "assigned":
      return (
        <div data-note="assigned" data-bots={(note.botIds ?? []).join(" ")}>
          <QuietNote>{text}</QuietNote>
        </div>
      );
    case "failed":
      return (
        <ErrorNote
          text={text}
          {...(note.detail
            ? { detail: t("groups.notes.failedDetail", { message: note.detail }) }
            : {})}
        />
      );
    case "memberStopped":
      return (
        <div data-note="memberStopped" className="flex flex-col gap-2">
          {note.text ? (
            <div className="rounded-xl bg-fill-1 px-4 py-3">
              <Markdown text={note.text} at={note.at} />
            </div>
          ) : null}
          <QuietNote>{[text, t("groups.notes.memberStoppedHint")].join(". ")}</QuietNote>
        </div>
      );
    case "memberSkipped":
    case "quieted":
    case "unquieted":
      return (
        <div data-note={note.note}>
          <QuietNote>{text}</QuietNote>
        </div>
      );
    case "paused": {
      const open = paused?.id === note.id;
      return (
        <div data-note="paused" className="flex flex-col items-center gap-2 text-center">
          <p className="text-footnote text-ink-2">{text}</p>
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
    default:
      return <QuietNote>{text}</QuietNote>;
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
  rows,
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
  pointed,
}: {
  /** The message the reader was sent to, set off from the rest. */
  pointed?: string;
  groupId: string;
  rows: readonly RoomRow[];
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
  const joinNames = useJoinNames();
  const self = useReaderMark();
  const pictures = usePeoplePictures(rows.some((entry) => entry.kind === "person" && entry.from));
  const writerOf = (entry: RoomRow | undefined) =>
    entry?.kind === "person" ? (entry.from?.id ?? self.id) : null;
  const now = Date.now();
  const place = useMemo(() => ({ chat: groupView(groupId) }), [groupId]);
  const latestReply = rows
    .flatMap((entry) => (entry.kind === "section" ? entry.turns : []))
    .findLast(finishedReply)?.id;
  const draw = (entry: RoomRow, before: RoomRow | undefined): ReactNode => {
    switch (entry.kind) {
      case "time":
        return <RoomTime key={entry.id} at={entry.at} now={now} language={i18n.language} />;
      case "person": {
        const from = entry.from?.id === self.id ? null : entry.from;
        return (
          <TakeMark key={entry.id} id={entry.id}>
            <div
              data-role="user"
              data-entry={entry.id}
              className="group flex flex-col items-end gap-1.5"
            >
              {writerOf(before) === writerOf(entry) ? null : (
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
                <NamedPeople.Provider value={entry.people ?? NOBODY}>
                  <PersonBubble
                    waiting={entry.pending === "sending"}
                    failed={entry.pending === "failed"}
                    text={entry.text}
                    {...(pointed === entry.id
                      ? { className: "ring-2 ring-focus-ring ring-offset-2 ring-offset-bg" }
                      : {})}
                  />
                </NamedPeople.Provider>
              ) : null}
              {entry.unasked || entry.joined ? (
                <p data-said-aside className="text-end text-caption text-ink-2">
                  {entry.joined
                    ? t("groups.named.joined", {
                        name:
                          members.find((member) => member.id === entry.joined)?.name ??
                          t("groups.notes.someone"),
                      })
                    : t("groups.named.only", {
                        names: joinNames((entry.people ?? NOBODY).map((each) => each.name)),
                        count: entry.people?.length ?? 1,
                      })}
                </p>
              ) : null}
              {entry.text && !entry.pending ? (
                <div
                  data-message-actions
                  className="-me-2 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 has-[[data-popup-open]]:opacity-100 pointer-coarse:opacity-100 pointer-coarse:[&_button]:size-11"
                >
                  <MessageMenu message={{ rowId: null, role: "user", text: entry.text }} />
                </div>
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
          </TakeMark>
        );
      }
      case "routine":
        return (
          <article key={entry.id} className="flex flex-col gap-2 rounded-xl bg-fill-1 px-4 py-3">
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
      case "fold":
        return (
          <FoldRow key={entry.id} fold={entry} members={members}>
            {entry.entries.map((inside, index) => draw(inside, entry.entries[index - 1]))}
          </FoldRow>
        );
      case "quiet":
        return <QuietLine key={entry.id} botIds={entry.botIds} members={members} />;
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
  };
  return (
    <MessagePlaceContext.Provider value={place}>
      <Mentions.Provider value={mentions}>
        <div className="flex flex-col gap-6">
          {hasEarlier ? (
            <div className="flex justify-center">
              <Button id="group-earlier" onClick={onEarlier} busy={loadingEarlier}>
                {t(loadingEarlier ? "chat.loadingEarlier" : "chat.earlier")}
              </Button>
            </div>
          ) : null}
          {rows.map((row, index) => draw(row, rows[index - 1]))}
        </div>
      </Mentions.Provider>
    </MessagePlaceContext.Provider>
  );
});
