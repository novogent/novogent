import { groupReactions, messageClock, type TimelineEntry } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { Spinner } from "@novogent/ui/components/spinner";
import { cn } from "@novogent/ui/lib/utils";
import {
  AlertCircle,
  AudioLines,
  Check,
  Copy,
  FileText,
  ListEnd,
  Pencil,
  Pin,
  PinOff,
  RotateCw,
  TextQuote,
} from "lucide-react";
import { memo, useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { useDownload } from "@/components/files/shared";
import { VoiceNote } from "@/components/voice/voice-note";

import { BranchAction } from "./branch";
import { Markdown } from "./markdown";
import { MessageMenu } from "./message-menu";
import { useChatFileDownload } from "./chat-file";
import { usePanelFile, type PanelFile } from "./panel-file";
import { usePin, type PinTarget } from "./pins";
import { ReactionPicker } from "./reaction-picker";
import { PersonBubble } from "./bubbles";
import { PersonSpeaker } from "./speaker";
import { StepImage } from "./step-image";
import { useCopy } from "./use-copy";

type User = Extract<TimelineEntry, { kind: "user" }>;

/**
 * The reactions on a message, one mark per emoji with its count, the person's own in the accent.
 * With `onToggle` each mark is a button: the person's own takes it off, another puts the same emoji
 * on as theirs (one reaction each, so it replaces theirs). A reaction reads as written.
 */
function Reactions({
  reactions,
  botName,
  onToggle,
}: {
  reactions?: { emoji: string; author: string }[];
  botName: string;
  onToggle?: (emoji: string) => void;
}) {
  const { t } = useTranslation();
  const groups = groupReactions(reactions);
  if (groups.length === 0) return null;
  return (
    <ul aria-label={t("chat.actions.reactions")} className="flex flex-wrap gap-1">
      {groups.map((group) => {
        const bot = group.authors.includes("agent");
        const who = { name: botName, reaction: group.emoji };
        const title =
          bot && group.mine
            ? t("chat.actions.fromBoth", who)
            : bot
              ? t("chat.actions.fromBot", who)
              : t("chat.actions.fromYou", who);
        const look = cn(
          "inline-flex h-7 items-center gap-1 rounded-full px-2 text-footnote tabular-nums",
          group.mine ? "bg-accent-soft text-accent" : "bg-fill-2 text-ink-2",
        );
        const content = (
          <>
            <span className="text-body leading-none">{group.emoji}</span>
            {group.authors.length > 1 ? <span>{group.authors.length}</span> : null}
          </>
        );
        return (
          <li
            key={group.emoji}
            data-reaction={group.mine ? "mine" : "other"}
            className="animate-pop"
          >
            {onToggle ? (
              <button
                type="button"
                aria-pressed={group.mine}
                title={title}
                onClick={() => onToggle(group.emoji)}
                className={cn("pressable", look, !group.mine && "hover:bg-fill-3")}
              >
                {content}
              </button>
            ) : (
              <span title={title} className={look}>
                {content}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

const attached =
  "inline-flex h-11 max-w-full items-center gap-2 rounded-xl bg-fill-1 px-3 text-footnote";

/**
 * A file the person sent with a message: in a Bot's chat it opens in the panel (the side panel when
 * wide, the drawer on a phone); where there is no panel it downloads.
 */
function AttachedFile({
  botId,
  name,
  path,
  folderPath,
}: {
  botId: string;
  name: string;
  path: string;
  folderPath: string | undefined;
}) {
  const { t } = useTranslation();
  const beside = usePanelFile();
  const download = useChatFileDownload(botId);
  const folderDownload = useDownload();
  const busy = download.isPending || folderDownload.isPending;
  const file: PanelFile = folderPath
    ? { kind: "folder", path: folderPath }
    : { kind: "chat", door: "attachment", path, name, size: null };
  return (
    <button
      type="button"
      data-attached={name}
      aria-busy={busy || undefined}
      disabled={busy}
      onClick={() =>
        beside
          ? beside(file)
          : file.kind === "folder"
            ? folderDownload.mutate(file.path)
            : download.mutate(file)
      }
      aria-label={
        beside
          ? t("chat.replyFile.openNamed", { name })
          : t("chat.replyFile.downloadNamed", { name })
      }
      className={`pressable ${attached} hover:bg-fill-2`}
    >
      {busy ? (
        <Spinner className="size-4 text-accent" />
      ) : (
        <FileText aria-hidden className="size-4 shrink-0 text-accent" />
      )}
      <span className="truncate">{name}</span>
    </button>
  );
}

/** Whether a tap on a message has shown its actions; a press anywhere outside it hides them. */
function useTapShown() {
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const hide = (event: PointerEvent) => {
      if (!(event.target instanceof Node && root.current?.contains(event.target))) setOpen(false);
    };
    document.addEventListener("pointerdown", hide);
    return () => document.removeEventListener("pointerdown", hide);
  }, [open]);
  return { root, open, toggle: () => setOpen((was) => !was) };
}

/**
 * A message a person sent, in a bubble on the right, its actions under it. The first of a run
 * carries its writer's name and picture above it; only the reader's own can be taken back or sent
 * again.
 */
export const UserMessage = memo(function UserMessage({
  entry,
  botId,
  botName,
  writer,
  other,
  editable,
  dimmed,
  onEdit,
  onRetry,
  onTakeBack,
  onQueued,
  spoken = false,
}: {
  entry: User;
  botId: string;
  botName: string;
  /** Who wrote it, when it opens a run of their messages. */
  writer?: { name: string; picture: string | null };
  /** Written by someone other than the reader. */
  other: boolean;
  /** The newest stored message, which can be edited and sent again. */
  editable: boolean;
  /** A message after the one being edited, which the edit would drop. */
  dimmed: boolean;
  onEdit: (entry: User) => void;
  onRetry: (pendingId: string) => void;
  onTakeBack: (pendingId: string) => void;
  /** Edits the reader's queued message, or sends it into the reply now; not for one with files. */
  onQueued: (pendingId: string, change: "edit" | "now") => void;
  /** Said on a call rather than typed: a small waveform marks it. */
  spoken?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const { copied, copy } = useCopy();
  const images = entry.attachments.filter((file) => file.kind === "image");
  const files = entry.attachments.filter((file) => file.kind === "file");
  const notes = entry.attachments.flatMap((file) =>
    file.kind === "audio" && "path" in file ? [file.path] : [],
  );
  const failed = entry.pending === "failed";
  const shown = useTapShown();
  return (
    <div
      ref={shown.root}
      data-entry={entry.id}
      data-role="user"
      data-row={entry.rowId ?? undefined}
      // How a message on its way stands (sending, redirected, steered, queued, failed), for specs.
      data-pending={entry.pending}
      className={`group flex flex-col items-end gap-1.5 transition-opacity ${dimmed ? "opacity-40" : ""}`}
    >
      {writer ? <PersonSpeaker name={writer.name} picture={writer.picture} /> : null}
      {images.length ? (
        <div className="flex flex-wrap justify-end gap-2">
          {images.map((image) =>
            "path" in image ? (
              <StepImage
                key={image.path}
                botId={botId}
                path={image.path}
                botName={botName}
                size="sm"
              />
            ) : image.preview ? (
              <img
                key={image.name}
                src={image.preview}
                alt={image.name}
                className="size-28 rounded-xl object-cover min-[640px]:size-36"
              />
            ) : null,
          )}
        </div>
      ) : null}
      {notes.map((path) => (
        <VoiceNote key={path} botId={botId} path={path} mine />
      ))}
      {entry.note ? (
        // The note's quote as the person sent it, apart from their own words in the bubble.
        <section
          data-carried-note
          aria-label={t("chat.lookout.sentWith")}
          className="max-w-[min(100%,34rem)] rounded-xl bg-fill-1 px-3.5 py-3"
        >
          <Markdown text={entry.note} />
        </section>
      ) : null}
      {files.length ? (
        <ul className="flex flex-wrap justify-end gap-2">
          {files.map((file) => (
            <li key={file.name} className="max-w-52">
              {"path" in file ? (
                <AttachedFile
                  botId={botId}
                  name={file.name}
                  path={file.path}
                  folderPath={file.folderPath}
                />
              ) : (
                <span className={attached}>
                  <FileText aria-hidden className="size-4 shrink-0 text-accent" />
                  <span className="truncate">{file.name}</span>
                </span>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex max-w-full items-end gap-1">
        {spoken ? (
          <span className="mb-3 shrink-0 text-ink-2" title={t("call.spokenMark")}>
            <AudioLines aria-hidden className="size-3.5" />
            <span className="sr-only">{t("call.spokenMark")}</span>
          </span>
        ) : null}
        {entry.text ? (
          <PersonBubble
            data-find={entry.id}
            onClick={shown.toggle}
            waiting={entry.pending === "sending" || entry.pending === "queued"}
            failed={failed}
            text={entry.text}
          />
        ) : null}
      </div>
      <Reactions reactions={entry.reactions} botName={botName} />
      {!entry.pending ? (
        // A mouse shows the row on hover and keeps its room, so nothing below moves; a phone shows
        // it once the bubble is tapped. Hidden, it stays readable to a screen reader.
        <div
          data-message-actions
          className={`-me-2 flex items-center opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 has-[[data-popup-open]]:opacity-100 pointer-coarse:opacity-100 pointer-coarse:[&_button]:size-11 ${
            shown.open || !entry.text ? "" : "pointer-coarse:not-focus-within:sr-only"
          }`}
        >
          {entry.at !== null ? (
            <span className="px-1 text-caption text-ink-2 tabular-nums">
              {messageClock(entry.at, i18n.language)}
            </span>
          ) : null}
          {editable ? (
            <IconButton label={t("chat.actions.edit")} size="sm" onClick={() => onEdit(entry)}>
              <Pencil aria-hidden />
            </IconButton>
          ) : null}
          {entry.rowId !== null && entry.text ? (
            <PinAction
              target={{ rowId: entry.rowId, role: "user", text: entry.text, at: entry.at }}
            />
          ) : null}
          {entry.rowId !== null && entry.text ? <BranchAction rowId={entry.rowId} /> : null}
          <IconButton
            label={copied ? t("chat.actions.copied") : t("chat.actions.copy")}
            size="sm"
            onClick={() => void copy(entry.text)}
          >
            {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
          </IconButton>
          {entry.text && entry.rowId !== null ? (
            <MessageMenu message={{ rowId: entry.rowId, role: "user", text: entry.text }} />
          ) : null}
        </div>
      ) : null}
      {entry.pending === "sending" ? (
        <span className="inline-flex items-center gap-1 text-caption text-ink-2">
          <Spinner className="size-3" />
          {t("chat.sending")}
        </span>
      ) : entry.pending === "redirected" || entry.pending === "steered" ? (
        <span className="text-caption text-ink-2">{t(`chat.${entry.pending}`)}</span>
      ) : entry.pending === "queued" && other ? (
        <span className="flex items-center gap-1 text-caption text-ink-2">
          <ListEnd aria-hidden className="size-3.5" />
          {t("chat.queued")}
        </span>
      ) : entry.pending === "queued" && entry.pendingId ? (
        <span className="flex flex-wrap items-center justify-end gap-1 text-caption text-ink-2">
          <ListEnd aria-hidden className="size-3.5" />
          {t("chat.queued")}
          {entry.attachments.length === 0 ? (
            <>
              <Button
                variant="accent"
                size="sm"
                name="send-now"
                onClick={() => onQueued(entry.pendingId ?? "", "now")}
              >
                {t("chat.sendNow")}
              </Button>
              <IconButton
                label={t("chat.editQueued")}
                size="sm"
                name="edit-queued"
                onClick={() => onQueued(entry.pendingId ?? "", "edit")}
              >
                <Pencil aria-hidden />
              </IconButton>
            </>
          ) : null}
          <Button
            variant={entry.attachments.length === 0 ? "quiet" : "accent"}
            size="sm"
            name="take-back"
            onClick={() => onTakeBack(entry.pendingId ?? "")}
          >
            {t("chat.takeBack")}
          </Button>
        </span>
      ) : failed && entry.pendingId ? (
        <span className="flex items-center gap-1 text-caption">
          <AlertCircle aria-hidden className="size-3.5 text-danger" />
          <span className="text-danger">{t("chat.notSent")}</span>
          <Button
            variant="accent"
            size="sm"
            icon={<RotateCw aria-hidden />}
            onClick={() => onRetry(entry.pendingId ?? "")}
          >
            {t("chat.sendAgain")}
          </Button>
          <Button variant="quiet" size="sm" onClick={() => onTakeBack(entry.pendingId ?? "")}>
            {t("chat.editUnsent")}
          </Button>
        </span>
      ) : null}
    </div>
  );
});

/** Pins or unpins a stored message; nothing outside a chat that keeps pins. */
function PinAction({ target }: { target: PinTarget }) {
  const { t } = useTranslation();
  const pin = usePin(target.rowId);
  if (!pin) return null;
  return (
    <IconButton
      label={pin.pinned ? t("chat.actions.unpin") : t("chat.actions.pin")}
      size="sm"
      onClick={() => pin.toggle(target)}
    >
      {pin.pinned ? <PinOff aria-hidden /> : <Pin aria-hidden />}
    </IconButton>
  );
}

/**
 * Copy, quote, pin, continue in a new topic and react under a finished reply, with its time and the
 * reactions on it. Under an earlier reply a mouse shows the row on hover or focus inside the reply
 * (a `group/reply`) and keeps its room; the `latest` reply and a phone always show it. Reactions
 * always show.
 */
export function ReplyActions({
  text,
  botName,
  rowId,
  reactions,
  at,
  latest,
  onReact,
  onQuote,
  extra,
}: {
  text: string;
  botName: string;
  rowId: number | null;
  reactions?: { emoji: string; author: string }[];
  at: number | null;
  latest: boolean;
  onReact: (reaction: string | null, rowId: number) => Promise<void>;
  onQuote?: () => void;
  /** More actions after the reactions: Read aloud. */
  extra?: ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const { copied, copy } = useCopy();
  // The chat shows a reaction the moment it is given and puts the old one back if it fails.
  const mine = reactions?.find((each) => each.author === "user")?.emoji ?? null;
  const react = (value: string) => {
    if (rowId === null) return;
    onReact(mine === value ? null : value, rowId).catch(() => {
      toast.error(t("chat.actions.reactFailed"));
    });
  };
  return (
    <div className="flex flex-col gap-1.5">
      <Reactions
        reactions={reactions}
        botName={botName}
        {...(rowId !== null ? { onToggle: react } : {})}
      />
      <div
        className={cn(
          "-ms-2 flex flex-wrap items-center pointer-coarse:[&_button]:size-11",
          !latest &&
            "opacity-0 transition-opacity group-focus-within/reply:opacity-100 group-hover/reply:opacity-100 has-[[data-popup-open]]:opacity-100 pointer-coarse:opacity-100",
        )}
      >
        <IconButton
          label={copied ? t("chat.actions.copied") : t("chat.actions.copy")}
          size="sm"
          onClick={() => void copy(text)}
        >
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
        </IconButton>
        {onQuote ? (
          <IconButton label={t("chat.actions.quote")} size="sm" onClick={onQuote}>
            <TextQuote aria-hidden />
          </IconButton>
        ) : null}
        {rowId !== null && text ? (
          <PinAction target={{ rowId, role: "assistant", text, at }} />
        ) : null}
        {rowId !== null && text ? <BranchAction rowId={rowId} /> : null}
        {rowId !== null ? <ReactionPicker mine={mine} onPick={react} /> : null}
        {extra}
        {text && rowId !== null ? (
          <MessageMenu message={{ rowId, role: "assistant", text }} />
        ) : null}
        {at !== null ? (
          <span className="px-1 text-caption text-ink-2 tabular-nums">
            {messageClock(at, i18n.language)}
          </span>
        ) : null}
      </div>
    </div>
  );
}
