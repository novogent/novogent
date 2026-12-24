import { groupReactions, messageClock, type TimelineEntry } from "@novogent/core";
import { useApi } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Text } from "@novogent/ui-native/components/text";
import {
  AudioLines,
  Check,
  CircleAlert,
  Copy,
  FileText,
  ListEnd,
  Pencil,
  Pin,
  PinOff,
  RotateCw,
  TextQuote,
} from "lucide-react-native";
import { memo, type ReactNode, useState } from "react";
import { ActivityIndicator, Image, View } from "react-native";

import { useDownload } from "@/components/files/shared";
import { VoiceNote } from "@/components/voice/voice-note";

import { BranchAction } from "./branch";
import { PersonBubble } from "./bubbles";
import { useChatFileDownload } from "./chat-file";
import { Markdown } from "./markdown";
import { type PanelFile, usePanelFile } from "./panel-file";
import { type PinTarget, usePin } from "./pins";
import { ReactionPicker } from "./reaction-picker";
import { PersonSpeaker } from "./speaker";
import { useScreenReader } from "./spoken";
import { StepImage } from "./step-image";
import { useCopy } from "./use-copy";

type User = Extract<TimelineEntry, { kind: "user" }>;

/**
 * The reactions on a message, one mark per emoji with its count, the person's own in the accent.
 * With `onToggle` each mark is a button: the person's own takes it off, another puts the same emoji
 * on as theirs (one reaction each, so it replaces theirs).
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
    <View accessibilityLabel={t("chat.actions.reactions")} className="flex-row flex-wrap gap-1">
      {groups.map((group) => {
        const bot = group.authors.includes("agent");
        const who = { name: botName, reaction: group.emoji };
        const label =
          bot && group.mine
            ? t("chat.actions.fromBoth", who)
            : bot
              ? t("chat.actions.fromBot", who)
              : t("chat.actions.fromYou", who);
        return (
          <Pressable
            key={group.emoji}
            hitSlop={8}
            disabled={false}
            accessibilityRole={onToggle ? "button" : "text"}
            accessibilityLabel={label}
            accessibilityState={onToggle ? { selected: group.mine } : {}}
            onPress={onToggle ? () => onToggle(group.emoji) : undefined}
            className={`min-h-7 flex-row items-center gap-1 rounded-full px-2 ${
              group.mine ? "bg-accent-soft" : "bg-fill-2"
            }`}
          >
            <Text>{group.emoji}</Text>
            {group.authors.length > 1 ? (
              <Text size="footnote" tone="ink-2">
                {String(group.authors.length)}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const attached = "min-h-11 max-w-full flex-row items-center gap-2 rounded-xl bg-fill-1 px-3";

/** A file the person sent with a message: it opens over the chat, or downloads where none can. */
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
    <Pressable
      testID={`attached-${name}`}
      disabled={busy}
      accessibilityState={{ busy }}
      accessibilityLabel={t(beside ? "chat.replyFile.openNamed" : "chat.replyFile.downloadNamed", {
        name,
      })}
      onPress={() => {
        if (beside) beside(file);
        else if (file.kind === "folder") folderDownload.mutate(file.path);
        else if (file.kind === "chat") download.mutate(file);
      }}
      className={attached}
    >
      {busy ? <ActivityIndicator size="small" /> : <Icon icon={FileText} size={16} />}
      <Text size="footnote" numberOfLines={1} className="shrink">
        {name}
      </Text>
    </Pressable>
  );
}

/**
 * A message a person sent, in a bubble at the end side, its actions under it once it is pressed.
 * The first of a run carries its writer's name and picture above it; only the reader's own can be
 * taken back or sent again.
 */
export const UserMessage = memo(function UserMessage({
  entry,
  botId,
  botName,
  author,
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
  /** Who wrote it, which a screen reader hears before the words. */
  author: string;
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
  const reader = useScreenReader();
  const [open, setOpen] = useState(false);
  const images = entry.attachments.filter((file) => file.kind === "image");
  const files = entry.attachments.filter((file) => file.kind === "file");
  const notes = entry.attachments.flatMap((file) =>
    file.kind === "audio" && "path" in file ? [file.path] : [],
  );
  const failed = entry.pending === "failed";
  const { pendingId } = entry;
  const plain = entry.attachments.length === 0;
  return (
    <View testID="message-user" className={`items-end gap-1.5 ${dimmed ? "opacity-40" : ""}`}>
      {writer ? <PersonSpeaker name={writer.name} picture={writer.picture} /> : null}
      {images.length ? (
        <View className="flex-row flex-wrap justify-end gap-2">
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
              <Image
                key={image.name}
                source={{ uri: image.preview }}
                accessibilityLabel={image.name}
                className="size-28 rounded-xl"
              />
            ) : null,
          )}
        </View>
      ) : null}
      {notes.map((path) => (
        <VoiceNote key={path} botId={botId} path={path} mine />
      ))}
      {entry.note ? (
        // The note's quote as the person sent it, apart from their own words in the bubble.
        <View
          accessibilityLabel={t("chat.lookout.sentWith")}
          className="max-w-full rounded-xl bg-fill-1 px-3.5 py-3"
        >
          <Markdown text={entry.note} />
        </View>
      ) : null}
      {files.length ? (
        <View className="flex-row flex-wrap justify-end gap-2">
          {files.map((file) => (
            <View key={file.name} className="max-w-52">
              {"path" in file ? (
                <AttachedFile
                  botId={botId}
                  name={file.name}
                  path={file.path}
                  folderPath={file.folderPath}
                />
              ) : (
                <View className={attached}>
                  <Icon icon={FileText} size={16} />
                  <Text size="footnote" numberOfLines={1} className="shrink">
                    {file.name}
                  </Text>
                </View>
              )}
            </View>
          ))}
        </View>
      ) : null}
      {entry.text ? (
        <View className="max-w-full flex-row items-end justify-end gap-1">
          {spoken ? (
            <View accessible accessibilityLabel={t("call.spokenMark")} className="mb-3">
              <Icon icon={AudioLines} size={14} tone="ink-2" />
            </View>
          ) : null}
          <PersonBubble
            by={author}
            onPress={() => setOpen(!open)}
            expanded={open}
            waiting={entry.pending === "sending" || entry.pending === "queued"}
            failed={failed}
            text={entry.text}
          />
        </View>
      ) : null}
      <Reactions reactions={entry.reactions} botName={botName} />
      {!entry.pending && (open || reader || !entry.text) ? (
        <View testID="message-actions" className="-me-2 flex-row items-center">
          {entry.at !== null ? (
            <Text size="caption" tone="ink-2" className="px-1 tabular-nums">
              {messageClock(entry.at, i18n.language)}
            </Text>
          ) : null}
          {editable ? (
            <IconButton
              testID="edit"
              icon={Pencil}
              label={t("chat.actions.edit")}
              onPress={() => onEdit(entry)}
            />
          ) : null}
          {entry.rowId !== null && entry.text ? (
            <>
              <PinAction
                target={{ rowId: entry.rowId, role: "user", text: entry.text, at: entry.at }}
              />
              <BranchAction rowId={entry.rowId} />
            </>
          ) : null}
          <IconButton
            icon={copied ? Check : Copy}
            label={t(copied ? "chat.actions.copied" : "chat.actions.copy")}
            onPress={() => void copy(entry.text)}
          />
        </View>
      ) : null}
      {entry.pending === "sending" ? (
        <View className="flex-row items-center gap-1.5">
          <ActivityIndicator size="small" />
          <Text size="caption" tone="ink-2">
            {t("chat.sending")}
          </Text>
        </View>
      ) : entry.pending === "redirected" || entry.pending === "steered" ? (
        <Text size="caption" tone="ink-2">
          {t(`chat.${entry.pending}`)}
        </Text>
      ) : entry.pending === "queued" ? (
        <View className="flex-row flex-wrap items-center justify-end gap-1">
          <Icon icon={ListEnd} size={14} tone="ink-2" />
          <Text size="caption" tone="ink-2" accessibilityLiveRegion="polite">
            {t("chat.queued")}
          </Text>
          {!other && pendingId ? (
            <>
              {plain ? (
                <>
                  <Button testID="send-now" size="sm" onPress={() => onQueued(pendingId, "now")}>
                    {t("chat.sendNow")}
                  </Button>
                  <IconButton
                    testID="edit-queued"
                    icon={Pencil}
                    label={t("chat.editQueued")}
                    onPress={() => onQueued(pendingId, "edit")}
                  />
                </>
              ) : null}
              <Button
                testID="take-back"
                variant={plain ? "quiet" : "secondary"}
                size="sm"
                onPress={() => onTakeBack(pendingId)}
              >
                {t("chat.takeBack")}
              </Button>
            </>
          ) : null}
        </View>
      ) : failed && pendingId ? (
        <View className="flex-row flex-wrap items-center justify-end gap-1">
          <Icon icon={CircleAlert} size={14} tone="danger" />
          <Text size="caption" tone="danger" accessibilityLiveRegion="polite">
            {t("chat.notSent")}
          </Text>
          <Button testID="send-again" size="sm" icon={RotateCw} onPress={() => onRetry(pendingId)}>
            {t("chat.sendAgain")}
          </Button>
          <Button variant="quiet" size="sm" onPress={() => onTakeBack(pendingId)}>
            {t("chat.editUnsent")}
          </Button>
        </View>
      ) : null}
    </View>
  );
});

/** Pins or unpins a stored message; nothing outside a chat that keeps pins. */
function PinAction({ target }: { target: PinTarget }) {
  const { t } = useTranslation();
  const pin = usePin(target.rowId);
  if (!pin) return null;
  return (
    <IconButton
      testID="pin"
      icon={pin.pinned ? PinOff : Pin}
      label={t(pin.pinned ? "chat.actions.unpin" : "chat.actions.pin")}
      onPress={() => pin.toggle(target)}
    />
  );
}

/**
 * Copy, quote, pin, continue in a new topic and react under a finished reply, with its time and the
 * reactions on it.
 */
export function ReplyActions({
  text,
  botName,
  rowId,
  reactions,
  at,
  onReact,
  onQuote,
  extra,
}: {
  text: string;
  botName: string;
  rowId: number | null;
  reactions?: { emoji: string; author: string }[];
  at: number | null;
  onReact: (reaction: string | null, rowId: number) => Promise<void>;
  onQuote?: () => void;
  /** More actions after the reactions: Read aloud. */
  extra?: ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const { tell } = useApi();
  const { copied, copy } = useCopy();
  // The chat shows a reaction the moment it is given and puts the old one back if it fails.
  const mine = reactions?.find((each) => each.author === "user")?.emoji ?? null;
  const react = (value: string) => {
    if (rowId === null) return;
    onReact(mine === value ? null : value, rowId).catch(() =>
      tell({ tone: "error", text: t("chat.actions.reactFailed") }),
    );
  };
  return (
    <View className="gap-1.5">
      <Reactions
        reactions={reactions}
        botName={botName}
        {...(rowId !== null ? { onToggle: react } : {})}
      />
      <View className="-ms-3 flex-row flex-wrap items-center">
        <IconButton
          testID="copy"
          icon={copied ? Check : Copy}
          label={t(copied ? "chat.actions.copied" : "chat.actions.copy")}
          onPress={() => void copy(text)}
        />
        {onQuote ? (
          <IconButton
            testID="quote"
            icon={TextQuote}
            label={t("chat.actions.quote")}
            onPress={onQuote}
          />
        ) : null}
        {rowId !== null && text ? (
          <>
            <PinAction target={{ rowId, role: "assistant", text, at }} />
            <BranchAction rowId={rowId} />
          </>
        ) : null}
        {rowId !== null ? <ReactionPicker mine={mine} onPick={react} /> : null}
        {extra}
        {at !== null ? (
          <Text size="caption" tone="ink-2" className="px-1 tabular-nums">
            {messageClock(at, i18n.language)}
          </Text>
        ) : null}
      </View>
    </View>
  );
}
