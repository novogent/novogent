import { chatFileKey, chatPageReader } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { Text } from "@novogent/ui-native/components/text";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Maximize2, Share } from "lucide-react-native";
import { type ReactNode, useMemo, useState } from "react";
import { ActivityIndicator, I18nManager, Image, View } from "react-native";

import { FileReader } from "@/components/files/file-view";
import { saveBlob, saveFolderFile, useDownload } from "@/components/files/shared";
import { FileContent, type FileSource } from "@/components/files/viewers";
import { Lightbox, LightboxDownload } from "@/components/lightbox";
import { useSession } from "@/lib/session";
import { openedFile, useOpenedRound } from "@/lib/temporary-files";

import { useChatFileDownload, useReadChatFile } from "./chat-file";
import { type PanelFile, panelFileName } from "./panel-file";

/** A file a chat named, read through its door and shown by its kind. */
export function ChatFile({
  botId,
  file,
}: {
  botId: string;
  file: Extract<PanelFile, { kind: "chat" }>;
}) {
  const { t } = useTranslation();
  const { client } = useSession();
  const read = useReadChatFile();
  const download = useChatFileDownload(botId);
  const source = useMemo<FileSource>(
    () => ({
      name: file.name,
      size: file.size,
      key: (as) => chatFileKey(botId, file, as),
      read: (signal) => read(file.door, botId, file.path, signal),
      page: chatPageReader(client, file.door, botId, file.path),
      src: null,
      elsewhere: (
        <Button
          testID="download"
          variant="primary"
          icon={Share}
          busy={download.isPending}
          onPress={() => download.mutate(file)}
        >
          {t("phone.files.share")}
        </Button>
      ),
    }),
    [botId, file, download, client, read, t],
  );
  return <FileContent source={source} />;
}

/** The head of what the panel shows over its tab: the way back, its name and its actions. */
export function ReaderHead({
  title,
  backLabel,
  onBack,
  children,
}: {
  title: string;
  backLabel: string;
  onBack: () => void;
  children?: ReactNode;
}) {
  return (
    <View className="flex-row items-center gap-1 px-2">
      <IconButton
        testID="panel-back"
        icon={I18nManager.isRTL ? ChevronRight : ChevronLeft}
        label={backLabel}
        onPress={onBack}
      />
      <Text size="subhead" strong numberOfLines={1} accessibilityRole="header" className="flex-1">
        {title}
      </Text>
      {children}
    </View>
  );
}

/**
 * One file read inside the panel: the way back to the tab under it, the name, the phone's share
 * sheet and, for a working-folder file, its Files page (edit and history).
 */
export function PanelReader({
  botId,
  file,
  backLabel,
  onBack,
  onLeave,
}: {
  botId: string;
  file: PanelFile;
  backLabel: string;
  onBack: () => void;
  /** Closes the panel and goes to a page. */
  onLeave: (path: `/${string}`) => void;
}) {
  const { t } = useTranslation();
  const name = panelFileName(file);
  const folderDownload = useDownload();
  const chatDownload = useChatFileDownload(botId);
  const id = file.kind === "folder" ? file.path : `${file.door}:${file.path}`;
  return (
    <View testID="panel-reader" className="flex-1 gap-3">
      <ReaderHead title={name} backLabel={backLabel} onBack={onBack}>
        <IconButton
          testID="panel-share"
          icon={Share}
          label={t("phone.files.shareNamed", { name })}
          disabled={folderDownload.isPending || chatDownload.isPending}
          onPress={() =>
            file.kind === "folder" ? folderDownload.mutate(file.path) : chatDownload.mutate(file)
          }
        />
        {file.kind === "folder" ? (
          <IconButton
            testID="panel-full"
            icon={Maximize2}
            label={t("chat.panel.openInFiles", { file: name })}
            onPress={() => onLeave(`/files/view?${new URLSearchParams({ path: file.path })}`)}
          />
        ) : null}
      </ReaderHead>
      {file.kind === "folder" ? (
        <FileReader key={file.path} path={file.path} />
      ) : (
        <ChatFile key={id} botId={botId} file={file} />
      )}
    </View>
  );
}

/**
 * A picture a tab or a message lists, over the whole screen: its name, the phone's share sheet and
 * the picture, which fingers bring closer.
 */
export function PictureLightbox({
  botId,
  file,
  onClose,
}: {
  botId: string;
  file: PanelFile;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const session = useSession();
  const read = useReadChatFile();
  const round = useOpenedRound();
  const name = panelFileName(file);
  const folderDownload = useDownload();
  const chatDownload = useChatFileDownload(botId);
  const [broken, setBroken] = useState(false);
  const picture = useQuery({
    queryKey: [
      ...(file.kind === "folder"
        ? ["files", "blob", file.path, "picture"]
        : chatFileKey(botId, file, "blob")),
      "phone",
      round,
    ],
    queryFn: async ({ signal }) => {
      const save =
        file.kind === "folder"
          ? saveFolderFile(session, file.path)
          : saveBlob((stop) => read(file.door, botId, file.path, stop));
      return (await openedFile(name, (place) => save(place, signal))).uri;
    },
    // A working-folder picture is read again on each opening, in case it changed.
    staleTime: file.kind === "folder" ? 0 : Number.POSITIVE_INFINITY,
    meta: { ownErrorState: true },
  });
  return (
    <Lightbox
      open
      onClose={onClose}
      title={name}
      actions={
        <LightboxDownload
          name={name}
          busy={folderDownload.isPending || chatDownload.isPending}
          onDownload={() =>
            file.kind === "folder" ? folderDownload.mutate(file.path) : chatDownload.mutate(file)
          }
        />
      }
    >
      {picture.isError || broken ? (
        <View className="flex-1 items-center justify-center px-6">
          <Text tone="ink-2">{t("files.view.loadError")}</Text>
        </View>
      ) : picture.data ? (
        <Image
          source={{ uri: picture.data }}
          accessibilityLabel={name}
          resizeMode="contain"
          onError={() => setBroken(true)}
          className="size-full"
        />
      ) : (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator accessibilityLabel={t("common.loading")} />
        </View>
      )}
    </Lightbox>
  );
}
