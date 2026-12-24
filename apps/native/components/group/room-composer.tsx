import {
  activeMention,
  type GroupUpload,
  insertMention,
  LONG_PASTE_CHARS,
  type MentionOption,
  mentionOptions,
  mentionRanges,
  mentionWord,
} from "@novogent/core";
import { type MemberView, useGroupFileCheck } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Text } from "@novogent/ui-native/components/text";
import { Paperclip, Users } from "lucide-react-native";
import {
  type ReactNode,
  type Ref,
  useCallback,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { ScrollView, View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { SendDisc, StopButton } from "@/components/chat/composer-parts";
import { FileSourcesMenu, PickedFiles, usePickedFiles } from "@/components/files/picked-files";
import { RichField, type RichFieldHandle } from "@/components/rich-field/rich-field";
import { MachineLabel, MachineStatus, type MachineText } from "@/components/roster/machines";
import { LocalFile, useFileSources } from "@/lib/upload";

/** The reserved word Hermes reads as the whole group, in every language. */
const EVERYONE = "everyone";

export interface RoomComposerHandle {
  focus: () => void;
  setText: (text: string) => void;
  /** Puts back the files of a message that was taken back. */
  addFiles: (files: readonly GroupUpload[]) => void;
}

/**
 * The group's composer: the text field, where a typed "@" lists the members over it (everyone first)
 * and chosen names are tinted in that Bot's colour; the ways to add files; and Send, naming whoever
 * will answer, or Stop while the group works and the field is empty.
 */
export function RoomComposer({
  ref,
  members,
  machines,
  draft,
  onDraft,
  quotes,
  working,
  sendTo,
  onSubmit,
  onStop,
}: {
  ref?: Ref<RoomComposerHandle>;
  members: readonly MemberView[];
  machines: ReadonlyMap<string, MachineText>;
  draft: string;
  onDraft: (value: string) => void;
  /** The passages the message quotes, over the field; with any, an empty field can be sent. */
  quotes?: ReactNode;
  working: boolean;
  /** "Send to <names>" when the message asks some members; absent when it asks everyone. */
  sendTo?: string;
  /** False when the message was not taken; its files then stay here. */
  onSubmit: (text: string, files: GroupUpload[]) => boolean;
  onStop: () => void;
}) {
  const { t } = useTranslation();
  const picked = usePickedFiles();
  const noFiles = members.some((member) => member.elsewhere);
  const check = useGroupFileCheck(noFiles);
  const field = useRef<RichFieldHandle>(null);
  const [caret, setCaret] = useState(0);
  const [closedAt, setClosedAt] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [tall, setTall] = useState(false);

  const mention = activeMention(draft, caret);
  const options = mention ? mentionOptions(mention.query, members) : [];
  const open = mention !== null && options.length > 0 && closedAt !== mention.start;
  const empty = draft.trim().length === 0 && picked.files.length === 0 && !quotes;

  const tints = useCallback(
    (text: string) =>
      mentionRanges(text, members).map(({ start, end, member }) => ({
        start,
        end,
        ...(member ? { hue: member.hue } : {}),
      })),
    [members],
  );

  const place = (text: string, at: number) => {
    onDraft(text);
    requestAnimationFrame(() => {
      field.current?.focus(at);
      setCaret(at);
    });
  };

  const addFiles = (files: LocalFile[]) =>
    picked.add(
      check(
        files,
        picked.files.map(({ file }) => file),
      ),
    );
  const sources = useFileSources(addFiles);

  useImperativeHandle(ref, () => ({
    focus: () => field.current?.focus(),
    setText: (text) => place(text, text.length),
    addFiles: (files) =>
      addFiles(files.flatMap(({ file }) => (file instanceof LocalFile ? [file] : []))),
  }));

  const onChange = (text: string, at: number) => {
    const grown = text.length - draft.length;
    // A long paste goes as a file, as on the web; a phone tells of a paste only by its text.
    if (grown > LONG_PASTE_CHARS && !noFiles) {
      void sources.pasteText(text.slice(at - grown, at));
      onDraft(text.slice(0, at - grown) + text.slice(at));
      setCaret(at - grown);
      return;
    }
    onDraft(text);
    setCaret(at);
    setClosedAt(null);
  };

  const pick = (option: MentionOption<MemberView>) => {
    if (!mention) return;
    const next = insertMention(
      draft,
      { start: mention.start, caret },
      option.kind === "everyone" ? EVERYONE : mentionWord(option.member, members),
    );
    place(next.text, next.caret);
  };

  const submit = () => {
    if (empty) return;
    const files = picked.files.map(({ file, preview }) => ({
      file,
      ...(preview ? { preview } : {}),
    }));
    if (onSubmit(draft, files)) picked.take();
  };

  return (
    <View className="gap-2">
      {open ? (
        <ScrollView
          testID="mentions"
          accessibilityLabel={t("groups.picker.label")}
          keyboardShouldPersistTaps="always"
          style={{ maxHeight: 264, flexGrow: 0 }}
          className="rounded-3xl bg-elevated shadow-float"
          contentContainerStyle={{ padding: 6 }}
        >
          {options.map((option) => (
            <MentionRow
              key={option.kind === "everyone" ? EVERYONE : option.member.id}
              option={option}
              members={members}
              machine={option.kind === "everyone" ? undefined : machines.get(option.member.id)}
              onPress={() => pick(option)}
            />
          ))}
        </ScrollView>
      ) : null}
      {noFiles ? (
        <Text size="caption" tone="ink-2" className="px-4">
          {t("groups.files.elsewhere")}
        </Text>
      ) : null}
      <View
        className={`gap-2 bg-elevated p-2 shadow-float ${
          tall || picked.files.length > 0 || quotes ? "rounded-3xl" : "rounded-full"
        }`}
      >
        {quotes}
        <PickedFiles files={picked.files} onRemove={picked.remove} />
        <View className="flex-row items-end gap-2">
          <IconButton
            testID="group-files"
            icon={Paperclip}
            label={t("groups.files.add")}
            accessibilityHint={noFiles ? t("groups.files.elsewhere") : undefined}
            disabled={noFiles}
            onPress={() => setAdding(true)}
          />
          <View className="flex-1">
            <RichField
              ref={field}
              id="group-composer"
              label={t("groups.placeholder")}
              placeholder={t("groups.placeholder")}
              value={draft}
              onChange={onChange}
              onCaret={setCaret}
              tints={tints}
              onTall={setTall}
              onFocus={() => setClosedAt(null)}
              onBlur={() => setClosedAt(mention?.start ?? null)}
            />
          </View>
          {working && empty ? (
            <StopButton id="group-stop" layout="pill" label={t("groups.stop")} onStop={onStop} />
          ) : (
            <SendDisc
              id="group-send"
              disabled={empty}
              label={sendTo ?? t("groups.send")}
              onPress={submit}
            />
          )}
        </View>
      </View>
      <FileSourcesMenu open={adding} onClose={() => setAdding(false)} sources={sources} />
    </View>
  );
}

function MentionRow({
  option,
  members,
  machine,
  onPress,
}: {
  option: MentionOption<MemberView>;
  members: readonly MemberView[];
  machine: MachineText | undefined;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const everyone = option.kind === "everyone";
  const name = everyone ? t("groups.picker.everyone") : mentionWord(option.member, members);
  const hint = everyone ? t("groups.picker.everyoneHint") : machine?.label;
  return (
    <Pressable
      testID={`mention-${everyone ? EVERYONE : option.member.id}`}
      accessibilityLabel={[name, hint].filter(Boolean).join(", ")}
      onPress={onPress}
      className="min-h-11 flex-row items-center gap-3 rounded-2xl px-3 py-1.5"
    >
      {everyone ? (
        <View className="size-7 items-center justify-center rounded-full bg-fill-2">
          <Icon icon={Users} size={14} tone="ink-2" />
        </View>
      ) : (
        <BotFace botId={option.member.id} hue={option.member.hue} size={28} />
      )}
      <View className="flex-1">
        <Text size="subhead" strong numberOfLines={1}>
          {name}
        </Text>
        {everyone ? (
          <Text size="footnote" tone="ink-2" numberOfLines={1}>
            {hint}
          </Text>
        ) : (
          <>
            <MachineLabel machine={machine} />
            <MachineStatus machine={machine} />
          </>
        )}
      </View>
    </Pressable>
  );
}
