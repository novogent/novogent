import type { Deliverable } from "@novogent/api/schemas/chat";
import { extensionOf, fileCategory } from "@novogent/api/schemas/file-kinds";
import { fileSize, viewerOf } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Text } from "@novogent/ui-native/components/text";
import { Play, Share, X } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, View } from "react-native";

import { FILE_ICONS } from "@/components/files/icons";
import { VoiceNote } from "@/components/voice/voice-note";
import { go } from "@/lib/go";

import { useChatFileDownload } from "./chat-file";
import { type PanelFile, usePanelFile } from "./panel-file";
import { ChatFile } from "./panel-reader";
import { StepImage } from "./step-image";

/**
 * The files a reply hands over: pictures (charts among them) shown in place, recordings as voice
 * notes to play, other files as cards.
 */
export function ReplyFiles({
  files,
  botId,
  botName,
}: {
  files: Deliverable[];
  botId: string;
  botName: string;
}) {
  const isRecording = (file: Deliverable) => fileCategory(file.name) === "audio";
  const pictures = files.filter((file) => file.kind === "image");
  const others = files.filter((file) => file.kind === "file");
  return (
    <View className="mt-3 gap-2">
      {pictures.length > 0 ? (
        <View className="flex-row flex-wrap gap-2">
          {pictures.map((file) => (
            <StepImage key={file.path} botId={botId} path={file.path} botName={botName} />
          ))}
        </View>
      ) : null}
      {others.filter(isRecording).map((file) => (
        <VoiceNote key={file.path} botId={botId} path={file.path} />
      ))}
      {others
        .filter((file) => !isRecording(file))
        .map((file) => (
          <FileCard key={file.path} file={file} botId={botId} />
        ))}
    </View>
  );
}

/**
 * A file a Bot handed over, as a card with the share sheet beside it. In a Bot's chat the card opens
 * the file over the chat; elsewhere one in the company's working folder opens on the Files page and
 * any other one goes to the share sheet. A video also plays under the card, read only once the
 * person asks.
 */
export function FileCard({ file, botId }: { file: Deliverable; botId: string }) {
  const { t, i18n } = useTranslation();
  const beside = usePanelFile();
  const { folderPath } = file;
  const label = extensionOf(file.name).toUpperCase() || null;
  const size = fileSize(file.size, i18n.language);
  const meta = label ? t("chat.replyFile.meta", { type: label, size }) : size;
  const download = useChatFileDownload(botId);
  const save = () => download.mutate({ door: "deliverable", path: file.path, name: file.name });
  const [playing, setPlaying] = useState(false);
  const named: Extract<PanelFile, { kind: "chat" }> = {
    kind: "chat",
    door: "deliverable",
    path: file.path,
    name: file.name,
    size: file.size,
  };
  const open = () => {
    if (beside) beside(folderPath ? { kind: "folder", path: folderPath } : named);
    else if (folderPath) go(`/files/view?path=${encodeURIComponent(folderPath)}`);
    else save();
  };
  return (
    <View className="w-full max-w-sm gap-2">
      <View className="min-h-14 flex-row items-center rounded-xl border border-line bg-fill-1 py-1 ps-2 pe-1">
        <View className="flex-1">
          <Pressable
            testID={`file-${file.name}`}
            accessibilityLabel={`${file.name}, ${meta}`}
            disabled={download.isPending}
            onPress={open}
            className="flex-row items-center gap-3 py-1"
          >
            <View className="size-10 items-center justify-center rounded-md bg-accent-soft">
              <Icon icon={FILE_ICONS[fileCategory(file.name)]} size={20} />
            </View>
            <View className="flex-1">
              <Text size="subhead" strong numberOfLines={2} ellipsizeMode="middle">
                {file.name}
              </Text>
              <Text size="footnote" tone="ink-2">
                {meta}
              </Text>
            </View>
          </Pressable>
        </View>
        {viewerOf(file.name) === "video" ? (
          <IconButton
            testID="file-play"
            icon={playing ? X : Play}
            label={
              playing
                ? t("chat.replyFile.closeVideo", { name: file.name })
                : t("chat.replyFile.play", { name: file.name })
            }
            onPress={() => setPlaying((on) => !on)}
          />
        ) : null}
        {download.isPending ? (
          <View className="size-control-md items-center justify-center">
            <ActivityIndicator accessibilityLabel={t("common.loading")} />
          </View>
        ) : (
          <IconButton
            testID="file-share"
            icon={Share}
            label={t("phone.files.shareNamed", { name: file.name })}
            onPress={save}
          />
        )}
      </View>
      {playing ? <ChatFile botId={botId} file={named} /> : null}
    </View>
  );
}
