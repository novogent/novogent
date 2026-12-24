import type { BusyInput } from "@novogent/api/schemas/bots";
import type { Command } from "@novogent/api/schemas/chat";
import {
  LONG_PASTE_CHARS,
  type PaletteItem,
  paletteItems,
  paletteQuery,
  type StagedFile,
} from "@novogent/core";
import type { SendWay } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Menu, type MenuAction } from "@novogent/ui-native/components/select";
import { Text } from "@novogent/ui-native/components/text";
import {
  ChevronUp,
  CornerUpRight,
  Layers,
  ListEnd,
  ListPlus,
  Paperclip,
  Pencil,
  Plus,
  SquareSlash,
  X,
} from "lucide-react-native";
import { type ReactNode, type Ref, useImperativeHandle, useRef, useState } from "react";
import { ScrollView, View } from "react-native";

import { FileSourcesMenu, PickedFiles } from "@/components/files/picked-files";
import { RichField, type RichFieldHandle } from "@/components/rich-field/rich-field";
import type { useAttachments } from "@/lib/upload";

import { SendDisc, shortName, StopButton } from "./composer-parts";
import { MONO } from "./markdown";

/** The ways a message can go while a reply is written. */
const BUSY_WAYS = [
  { how: "redirect", icon: CornerUpRight },
  { how: "steer", icon: ListPlus },
  { how: "queue", icon: ListEnd },
] as const;

export type { SendWay };

export interface ComposerHandle {
  focus: () => void;
  /** Puts text in the field (a draft brought back, a command's prefill, a starter). */
  setText: (text: string) => void;
}

export interface ComposerProps {
  ref?: Ref<ComposerHandle>;
  botName: string;
  /** The field's hint, when not the chat's "Message <name>". */
  placeholder?: string;
  draft: string;
  onDraft: (value: string) => void;
  /** The passages the message quotes, over the field; with any, an empty field can be sent. */
  quotes?: ReactNode;
  busy: boolean;
  editing: boolean;
  onStopEditing: () => void;
  /** The Bot's commands, offered as "/" is typed and from "+"; without them neither is. */
  commands?: Command[];
  /** The message's files on their way to the server. */
  attached: ReturnType<typeof useAttachments>;
  /** The Bot's choice for a message sent while it writes a reply: what Send does then. */
  busyInput?: BusyInput;
  /** Sends the field's text and files; `how` is a way the person picked while a reply is written. */
  onSubmit: (text: string, files: StagedFile[], how?: SendWay) => void;
  onStop: () => void;
  /** More items for the "+" menu (the Bot's connections, whether it asks first). */
  addItems?: readonly MenuAction[];
  /** A dot on "+": something in its menu waits (a connection's sign-in), or asking first is off. */
  addDot?: boolean;
  /** The microphone that turns speech into text. */
  accessory?: ReactNode;
}

/**
 * A chat's message box: a white pill over the thread with "+" (files, the commands, the Bot's apps
 * and whether it asks first), the field, the microphone while it is empty, and Send. While the Bot
 * works, Send does what the Bot's setting says, the chevron picks one of the other ways, and an
 * empty field offers Stop. A message with files waits for the reply to end. The chevron also sends
 * a request the Bot does in the background.
 */
export function Composer({
  ref,
  botName,
  placeholder,
  draft,
  onDraft,
  quotes: quoted,
  busy,
  editing,
  onStopEditing,
  commands,
  attached,
  busyInput,
  onSubmit,
  onStop,
  addItems = [],
  addDot = false,
  accessory,
}: ComposerProps) {
  const { t } = useTranslation();
  const field = useRef<RichFieldHandle>(null);
  const [menu, setMenu] = useState<"add" | "files" | "ways" | null>(null);
  const [tall, setTall] = useState(false);
  const { files, sources } = attached;

  const query = paletteQuery(draft);
  const items =
    query === null || commands === undefined ? [] : paletteItems(query, commands).slice(0, 40);
  const quotes = editing ? null : quoted;
  const empty = draft.trim().length === 0 && files.length === 0 && !quotes;
  const canChoose = busy && !empty && !editing && query === null;
  // Files join a reply being written only folded in at its next step, never as a change of course.
  const own = busyInput ?? "redirect";
  const chosen: BusyInput = files.length && own === "redirect" ? "queue" : own;

  const place = (text: string) => {
    onDraft(text);
    requestAnimationFrame(() => field.current?.focus(text.length));
  };
  useImperativeHandle(ref, () => ({ focus: () => field.current?.focus(), setText: place }));

  const onChange = (text: string, at: number) => {
    const grown = text.length - draft.length;
    // A long paste goes as a file, as on the web; a phone tells of a paste only by its text.
    if (grown > LONG_PASTE_CHARS && !editing) {
      void sources.pasteText(text.slice(at - grown, at));
      onDraft(text.slice(0, at - grown) + text.slice(at));
      return;
    }
    onDraft(text);
  };
  const submit = (how?: SendWay) => {
    if (empty) return;
    const staged = attached.take();
    if (staged) onSubmit(draft, staged, canChoose || how === "background" ? how : undefined);
  };
  const close = () => setMenu(null);
  const hint = placeholder ?? t("chat.placeholder", { name: shortName(botName) });

  return (
    <View className="gap-2">
      {items.length > 0 ? (
        <Palette
          items={items}
          onPick={(item) => place(`/${item.name}${item.takesArgument ? " " : ""}`)}
        />
      ) : null}
      <View
        className={`gap-2 bg-elevated p-2 shadow-float ${
          tall || files.length > 0 || editing || quotes ? "rounded-3xl" : "rounded-full"
        }`}
      >
        {editing ? (
          <View className="flex-row items-center gap-2 self-start rounded-full bg-accent-soft ps-3">
            <Icon icon={Pencil} size={14} />
            <Text size="footnote">{t("chat.composer.editing")}</Text>
            <IconButton
              testID="stop-editing"
              icon={X}
              label={t("chat.composer.stopEditing")}
              onPress={onStopEditing}
            />
          </View>
        ) : null}
        {quotes}
        <PickedFiles files={files} onRemove={attached.remove} onRetry={attached.retry} />
        <View className="flex-row items-end gap-1.5">
          <View>
            <IconButton
              testID="composer-add"
              icon={Plus}
              variant="soft"
              label={t("chat.composer.addMenu")}
              disabled={editing}
              onPress={() => setMenu("add")}
            />
            {addDot ? (
              <View
                pointerEvents="none"
                className="absolute end-0.5 top-0.5 size-3 rounded-full border-2 border-elevated bg-warning"
              />
            ) : null}
          </View>
          <View className="min-h-11 flex-1 justify-center py-2">
            <RichField
              ref={field}
              id="composer"
              label={placeholder ?? t("chat.placeholder", { name: botName })}
              placeholder={hint}
              value={draft}
              onChange={onChange}
              onTall={setTall}
            />
          </View>
          {/* Kept in its place while words or a reply come in: it holds a recording that goes on. */}
          {accessory && !editing ? (
            <View style={empty && !busy ? undefined : { display: "none" }}>{accessory}</View>
          ) : null}
          {busy && empty && !editing ? (
            <StopButton id="chat-stop" layout="pill" label={t("chat.stop")} onStop={onStop} />
          ) : empty && !editing && accessory ? null : (
            <>
              {canChoose ? (
                <IconButton
                  testID="send-ways"
                  icon={ChevronUp}
                  label={t("chat.composer.moreWays")}
                  onPress={() => setMenu("ways")}
                />
              ) : null}
              <SendDisc
                id="chat-send"
                disabled={empty}
                label={busy && !editing ? t(`chat.busyInput.${chosen}`) : t("chat.send")}
                onPress={() => submit()}
              />
            </>
          )}
        </View>
      </View>
      <Menu
        open={menu === "add"}
        onClose={close}
        title={t("chat.composer.addMenu")}
        actions={[
          { label: t("chat.composer.add"), icon: Paperclip, onPress: () => setMenu("files") },
          ...(commands
            ? [
                {
                  label: t("chat.composer.commands"),
                  icon: SquareSlash,
                  disabled: !empty,
                  onPress: () => place("/"),
                },
              ]
            : []),
          ...addItems,
        ]}
      />
      <FileSourcesMenu open={menu === "files"} onClose={close} sources={sources} />
      <Menu
        open={menu === "ways"}
        onClose={close}
        title={t("chat.composer.moreWays")}
        actions={[
          ...BUSY_WAYS.map(({ how, icon }) => ({
            label: t(`chat.busyInput.${how}`),
            icon,
            disabled: files.length > 0 && how === "redirect",
            onPress: () => submit(how),
          })),
          {
            label: t("chat.commands.background"),
            icon: Layers,
            disabled: draft.trim().length === 0 && !quotes,
            onPress: () => submit("background"),
          },
        ]}
      />
    </View>
  );
}

/** The commands that fit what is typed after "/", over the message box. */
function Palette({ items, onPick }: { items: PaletteItem[]; onPick: (item: PaletteItem) => void }) {
  const { t } = useTranslation();
  return (
    <ScrollView
      testID="commands"
      accessibilityLabel={t("chat.commands.label")}
      keyboardShouldPersistTaps="always"
      style={{ maxHeight: 264, flexGrow: 0 }}
      className="rounded-3xl bg-elevated shadow-float"
      contentContainerStyle={{ padding: 6 }}
    >
      {items.map((item) => {
        const title = item.own ? t(`chat.commands.${item.name}`) : item.name;
        const hint = item.own ? t(`chat.commands.${item.name}Hint`) : item.description;
        return (
          <Pressable
            key={item.name}
            testID={`command-${item.name}`}
            accessibilityLabel={[title, hint].filter(Boolean).join(", ")}
            onPress={() => onPick(item)}
            className="min-h-11 flex-row items-center gap-3 rounded-2xl px-3 py-1.5"
          >
            <View className="flex-1">
              <Text size="subhead" strong>
                {title}
              </Text>
              {hint ? (
                <Text size="footnote" tone="ink-2" numberOfLines={1}>
                  {hint}
                </Text>
              ) : null}
            </View>
            <Text size="caption" tone="ink-2" style={MONO}>
              {`/${item.name}`}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
