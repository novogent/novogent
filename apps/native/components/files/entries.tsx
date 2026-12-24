import type { Bot } from "@novogent/api/schemas/bots";
import { extensionOf, fileCategory } from "@novogent/api/schemas/file-kinds";
import type { FolderEntry } from "@novogent/api/schemas/files";
import { parentOf, viewerOf } from "@novogent/core";
import { type Editing, entryBots, useEntryWords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { IconButton } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { Menu, type MenuAction } from "@novogent/ui-native/components/select";
import { Text } from "@novogent/ui-native/components/text";
import { Image } from "expo-image";
import {
  Check,
  CircleCheck,
  Ellipsis,
  Folder,
  FolderInput,
  PencilLine,
  Share,
  SquareArrowOutUpRight,
  Trash2,
} from "lucide-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { go } from "@/lib/go";
import { useSession } from "@/lib/session";

import { FILE_ICONS } from "./icons";
import { fileUrl, saveFolderFile, useDownload, useOpenElsewhere } from "./shared";

/** An entry as a list shows it: a search inside files adds the line that matched. */
export type ListedEntry = FolderEntry & { match?: { line: number; text: string } };

/** What a list does with its entries: the writes of its menu, and picking several of them. */
export interface EntryHandlers {
  onEdit: (editing: Editing) => void;
  onDelete: (entry: FolderEntry) => void;
  /** Opens the entry's menu, which the page holds once for every list on it. */
  onMenu: (entry: FolderEntry) => void;
  /** The entries picked; null where a list's entries cannot be picked (search results). */
  picked: ReadonlySet<string> | null;
  onPick: (entry: FolderEntry, on: boolean) => void;
}

const TILE = {
  sm: { box: "size-8.5", icon: 16, folder: 18, face: 18 },
  md: { box: "size-10", icon: 17, folder: 20, face: 18 },
  lg: { box: "size-11", icon: 18, folder: 20, face: 22 },
} as const;

/**
 * A file's square: the icon of its kind over its extension, or a folder. A Bot's face at its
 * corner names the Bot whose own folder holds it.
 */
export function FileTile({
  name,
  folder,
  size,
  bot,
}: {
  name: string;
  folder: boolean;
  size: keyof typeof TILE;
  bot?: Bot;
}) {
  const tile = TILE[size];
  const ext = folder ? "" : extensionOf(name).toUpperCase();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className={`items-center justify-center rounded-lg bg-fill-1 ${tile.box}`}
    >
      <Icon
        icon={folder ? Folder : FILE_ICONS[fileCategory(name)]}
        size={folder ? tile.folder : tile.icon}
      />
      {ext ? (
        <Text size="tab" tone="ink-2" maxFontSizeMultiplier={1} numberOfLines={1}>
          {ext}
        </Text>
      ) : null}
      {bot ? (
        <View className="absolute -end-1.25 -bottom-1.25">
          <BotFace botId={bot.id} hue={hueForBot(bot)} size={tile.face} />
        </View>
      ) : null}
    </View>
  );
}

/** Pictures larger than this show their icon in the grid instead of being read whole. */
const THUMB_MAX = 8 * 1024 * 1024;

const openEntry = (entry: FolderEntry) =>
  go(`${entry.folder ? "/files" : "/files/view"}?path=${encodeURIComponent(entry.path)}`);

/** The menu of the entry last asked for, over whatever list it is in. */
export function EntryMenu({
  entry,
  open,
  onClose,
  handlers,
}: {
  entry: FolderEntry;
  open: boolean;
  onClose: () => void;
  handlers: EntryHandlers;
}) {
  const { t } = useTranslation();
  const session = useSession();
  const download = useDownload();
  const elsewhere = useOpenElsewhere();
  const { picked } = handlers;
  const actions: MenuAction[] = [
    ...(picked && !picked.has(entry.path)
      ? [
          {
            label: t("files.select.pick"),
            icon: CircleCheck,
            onPress: () => handlers.onPick(entry, true),
          },
        ]
      : []),
    ...(entry.folder
      ? []
      : [
          {
            label: t("phone.files.share"),
            icon: Share,
            onPress: () => download.mutate(entry.path),
          },
          {
            label: t("phone.files.openElsewhere"),
            icon: SquareArrowOutUpRight,
            onPress: () =>
              elsewhere.mutate({ name: entry.name, save: saveFolderFile(session, entry.path) }),
          },
        ]),
    {
      label: t("files.rename"),
      icon: PencilLine,
      onPress: () => handlers.onEdit({ kind: "rename", entry }),
    },
    {
      label: t("files.move"),
      icon: FolderInput,
      onPress: () => handlers.onEdit({ kind: "move", entries: [entry] }),
    },
    {
      label: t("files.delete"),
      icon: Trash2,
      danger: true,
      onPress: () => handlers.onDelete(entry),
    },
  ];
  return <Menu open={open} onClose={onClose} title={entry.name} actions={actions} />;
}

/** The round mark of a picked entry; the entry around it carries the state for a screen reader. */
export function PickMark({ checked }: { checked: boolean }) {
  return (
    <View
      className={`size-6 items-center justify-center rounded-full ${
        checked ? "bg-accent" : "border-2 border-line-strong bg-elevated"
      }`}
    >
      {checked ? <Icon icon={Check} size={14} tone="accent-ink" /> : null}
    </View>
  );
}

interface EntryProps {
  entry: ListedEntry;
  /** A flat list (search, filters) says which folder each entry is in. */
  showFolder?: boolean;
  bots: ReadonlyMap<string, Bot>;
  folderLabel: (path: string) => string;
  handlers: EntryHandlers;
}

/**
 * What a row and a tile share: the Bot an entry belongs to, its words, and its presses. A press
 * opens it, or picks it once anything is picked; a held press starts picking, or opens the menu
 * where nothing can be picked.
 */
function useEntry({ entry, showFolder, bots, folderLabel, handlers }: EntryProps) {
  const { t } = useTranslation();
  const { picked } = handlers;
  const owners = entryBots(entry, bots);
  const words = useEntryWords()(entry);
  const checked = picked?.has(entry.path) ?? false;
  const picking = (picked?.size ?? 0) > 0;
  const name = entry.folder ? folderLabel(entry.path) : entry.name;
  const line = entry.match
    ? t("files.matchLine", { line: entry.match.line, text: entry.match.text })
    : null;
  const meta = words.meta(showFolder ? folderLabel(parentOf(entry.path)) : null);
  return {
    ...owners,
    name,
    line,
    meta,
    checked,
    picking,
    press: {
      testID: `entry-${entry.name}`,
      accessibilityRole: picking ? ("checkbox" as const) : ("button" as const),
      accessibilityState: picking ? { checked } : {},
      accessibilityLabel: [name, line, meta].filter(Boolean).join(", "),
      accessibilityActions: [
        { name: "longpress", label: picked ? t("files.select.pick") : t("files.menu", { name }) },
      ],
      onAccessibilityAction: () => (picked ? handlers.onPick(entry, true) : handlers.onMenu(entry)),
      onPress: () => (picking ? handlers.onPick(entry, !checked) : openEntry(entry)),
      onLongPress: () => (picked ? handlers.onPick(entry, !checked) : handlers.onMenu(entry)),
    },
  };
}

/** An entry as a row: its kind, its name, and under it where it is, its size and when it changed. */
export function EntryRow(props: EntryProps) {
  const { entry, handlers } = props;
  const { t } = useTranslation();
  const { bot, holder, name, line, meta, checked, picking, press } = useEntry(props);
  return (
    <View className={`flex-row items-center ${checked ? "bg-accent-soft" : ""}`}>
      <Pressable
        {...press}
        className="min-h-15 flex-1 flex-row items-center gap-3 py-2 ps-3.5 active:bg-fill-2"
      >
        {bot ? (
          <BotFace botId={bot.id} hue={hueForBot(bot)} size={40} />
        ) : (
          <FileTile name={entry.name} folder={entry.folder} size="md" bot={holder} />
        )}
        <View className="flex-1">
          <Text size="subhead" strong={entry.folder} numberOfLines={2} ellipsizeMode="middle">
            {name}
          </Text>
          {line ? (
            <Text size="footnote" tone="ink-2" numberOfLines={2}>
              {line}
            </Text>
          ) : null}
          <Text size="footnote" tone="ink-3" numberOfLines={2}>
            {meta}
          </Text>
        </View>
        {picking ? (
          <View className="pe-4">
            <PickMark checked={checked} />
          </View>
        ) : null}
      </Pressable>
      {picking ? null : (
        <View className="pe-1.5">
          <IconButton
            testID={`menu-${entry.name}`}
            icon={Ellipsis}
            label={t("files.menu", { name: entry.name })}
            onPress={() => handlers.onMenu(entry)}
          />
        </View>
      )}
    </View>
  );
}

/** An entry as a tile of the grid: its picture or kind, its name and what changed when. */
export function EntryTile(props: EntryProps) {
  const { entry, handlers } = props;
  const { t } = useTranslation();
  const session = useSession();
  const { bot, holder, name, meta, checked, picking, press } = useEntry(props);
  const [broken, setBroken] = useState(false);
  const thumb =
    !broken && !entry.folder && viewerOf(entry.name) === "image" && (entry.size ?? 0) <= THUMB_MAX;
  const ext = entry.folder ? "" : extensionOf(entry.name).toUpperCase();
  return (
    <View className="flex-1">
      <Pressable
        {...press}
        className={`flex-1 gap-2 rounded-2xl border-2 p-2 pb-3 shadow-card active:opacity-70 ${
          checked ? "border-accent bg-accent-soft" : "border-elevated bg-elevated"
        }`}
      >
        <View className="h-24 items-center justify-center gap-1 overflow-hidden rounded-xl bg-fill-1">
          {thumb ? (
            <Image
              // The picture is the company's: it stays in memory and never in the disk cache.
              cachePolicy="memory"
              source={{
                uri: `${fileUrl(session, entry.path)}&v=${entry.at ?? 0}`,
                headers: session.headers(),
              }}
              recyclingKey={entry.path}
              contentFit="cover"
              onError={() => setBroken(true)}
              style={{ width: "100%", height: "100%" }}
            />
          ) : bot ? (
            <BotFace botId={bot.id} hue={hueForBot(bot)} size={48} />
          ) : (
            <>
              <Icon
                icon={entry.folder ? Folder : FILE_ICONS[fileCategory(entry.name)]}
                size={entry.folder ? 34 : 30}
              />
              {ext ? (
                <Text size="tab" tone="ink-2" numberOfLines={1}>
                  {ext}
                </Text>
              ) : null}
            </>
          )}
        </View>
        <View className="gap-0.75 px-1">
          <Text size="subhead" strong={entry.folder} numberOfLines={2} ellipsizeMode="middle">
            {name}
          </Text>
          <View className="flex-row items-center gap-1.75">
            {holder ? <BotFace botId={holder.id} hue={hueForBot(holder)} size={16} /> : null}
            <Text size="footnote" tone="ink-3" numberOfLines={2} className="shrink">
              {meta}
            </Text>
          </View>
        </View>
      </Pressable>
      <View className="absolute end-3 top-3">
        {picking ? (
          <View pointerEvents="none" className="p-1.5">
            <PickMark checked={checked} />
          </View>
        ) : (
          <IconButton
            testID={`menu-${entry.name}`}
            variant="raised"
            icon={Ellipsis}
            label={t("files.menu", { name: entry.name })}
            onPress={() => handlers.onMenu(entry)}
          />
        )}
      </View>
    </View>
  );
}
