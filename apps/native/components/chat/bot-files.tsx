import { fileCategory } from "@novogent/api/schemas/file-kinds";
import { botFolder } from "@novogent/api/schemas/files";
import { errorCode, fileSize, nameOf, parentOf, sortEntries } from "@novogent/core";
import { useApi, useCollator, useFileTime } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui-native/components/button";
import { Row, Tile } from "@novogent/ui-native/components/list";
import { ListSkeleton, LoadError } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Folder, FolderOpen } from "lucide-react-native";
import { useEffect, useState } from "react";
import { I18nManager, View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { FILE_ICONS } from "@/components/files/icons";
import { MoreButton, useFirst } from "@/components/files/long-list";
import { go } from "@/lib/go";

import type { PanelFile } from "./panel-file";

/**
 * The Bot's own folder of the working folder (`bots/<botId>/`, where it saves what it makes), over
 * its chat: folders open in place and a file opens in the panel's reader. `folder` is the subfolder
 * shown, relative to the Bot's folder, kept by the panel so the place survives a file read over it.
 * It reads the folder again after each turn.
 */
export function BotFiles({
  botId,
  name,
  folder,
  onFolder,
  onFile,
  version,
}: {
  botId: string;
  name: string;
  folder: string;
  onFolder: (folder: string) => void;
  onFile: (file: PanelFile) => void;
  /** Grows when a turn ends, when the Bot may have saved something. */
  version: number;
}) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const collator = useCollator();
  const root = botFolder(botId);
  const path = folder ? `${root}/${folder}` : root;
  const listing = useQuery({
    ...orpc.files.list.queryOptions({ input: { path } }),
    meta: { ownErrorState: true },
    retry: false,
  });
  const { refetch } = listing;
  useEffect(() => {
    if (version > 0) void refetch();
  }, [version, refetch]);

  const code = listing.isError ? errorCode(listing.error) : null;
  const rootLabel = t("chat.botFiles.root", { name });
  const above = parentOf(folder);
  const note =
    code === "SERVICE_UNAVAILABLE"
      ? t("files.noFolder")
      : code === "FORBIDDEN"
        ? t("phone.files.refused")
        : code === "NOT_FOUND"
          ? folder
            ? t("chat.botFiles.gone")
            : t("chat.botFiles.empty", { name })
          : listing.data?.entries.length === 0
            ? folder
              ? t("chat.botFiles.emptyFolder")
              : t("chat.botFiles.empty", { name })
            : null;

  return (
    <View testID="bot-files" className="gap-1 px-1">
      <View className="min-h-11 flex-row items-center gap-1 ps-1">
        {folder ? (
          <IconButton
            testID="bot-files-up"
            icon={I18nManager.isRTL ? ArrowRight : ArrowLeft}
            label={t("chat.botFiles.up", { folder: above ? nameOf(above) : rootLabel })}
            onPress={() => onFolder(above)}
          />
        ) : null}
        <Text
          size="footnote"
          tone="ink-2"
          strong
          accessibilityRole="header"
          accessibilityLiveRegion="polite"
          className="flex-1 px-3"
        >
          {folder ? nameOf(folder) : rootLabel}
        </Text>
        <IconButton
          testID="bot-files-page"
          icon={FolderOpen}
          label={t("chat.botFiles.onFilesPage")}
          onPress={() => go(`/files?path=${encodeURIComponent(path)}`)}
        />
      </View>
      {listing.isPending ? (
        <ListSkeleton />
      ) : note ? (
        <Text size="subhead" tone="ink-2" className="px-4 py-2">
          {note}
        </Text>
      ) : listing.isError ? (
        <LoadError
          message={t("chat.botFiles.loadError", { name })}
          onRetry={() => void refetch()}
          art={<BotFace botId={botId} size={48} />}
        />
      ) : (
        <Entries
          key={path}
          entries={sortEntries(listing.data.entries, "recent", collator)}
          onFolder={(entry) => onFolder(entry.slice(root.length + 1))}
          onFile={(entry) => onFile({ kind: "folder", path: entry })}
        />
      )}
    </View>
  );
}

function Entries({
  entries,
  onFolder,
  onFile,
}: {
  entries: ReturnType<typeof sortEntries>;
  onFolder: (path: string) => void;
  onFile: (path: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const fileTime = useFileTime();
  const [all, setAll] = useState(false);
  const { shown, more } = useFirst(entries, all);
  return (
    <>
      {shown.map((entry) => (
        <Row
          key={entry.path}
          testID={`bot-file-${entry.name}`}
          leading={<Tile icon={entry.folder ? Folder : FILE_ICONS[fileCategory(entry.name)]} />}
          title={entry.name}
          subtitle={[
            entry.folder
              ? t("files.folder")
              : entry.size !== null
                ? fileSize(entry.size, i18n.language)
                : null,
            entry.at !== null ? t("files.changed", { when: fileTime(entry.at) }) : null,
          ]
            .filter(Boolean)
            .join(" · ")}
          opens={entry.folder}
          onPress={() => (entry.folder ? onFolder(entry.path) : onFile(entry.path))}
        />
      ))}
      {more ? <MoreButton onPress={() => setAll(true)} /> : null}
    </>
  );
}
