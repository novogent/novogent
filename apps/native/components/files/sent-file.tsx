import { errorCode } from "@novogent/core";
import { useApi } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Text } from "@novogent/ui-native/components/text";
import { useMutation } from "@tanstack/react-query";
import { shareAsync } from "expo-sharing";
import { ImageOff, Share } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { Picture } from "@/components/chat/step-image";
import { LightboxDownload } from "@/components/lightbox";
import { givenFile } from "@/lib/temporary-files";

import { FILE_CARD, FileCardContent } from "./file-card";
import { type FileBytes, saveBlob } from "./shared";
import { FileContent, type FileSource, useOnPhone } from "./viewers";

/** A file kept with a message or a task, read through its own procedure. */
export interface SentFile {
  name: string;
  size: number;
  /** Shown as a picture in the page. */
  picture: boolean;
  /** Names the file in the query cache; its content never changes under one. */
  key: readonly unknown[];
  read: (signal?: AbortSignal) => Promise<FileBytes>;
}

function useSave(file: SentFile) {
  const { t } = useTranslation();
  const { tell } = useApi();
  return useMutation({
    mutationFn: async () => {
      const given = await givenFile(file.name, saveBlob(file.read));
      await shareAsync(given.uri, { dialogTitle: file.name, mimeType: given.type || undefined });
    },
    onError: (error) =>
      tell({
        tone: "error",
        text:
          errorCode(error) === "FORBIDDEN"
            ? t("phone.files.refused")
            : t("files.sent.failed", { name: file.name }),
      }),
  });
}

const sourceOf = (file: SentFile): Omit<FileSource, "elsewhere"> => ({
  name: file.name,
  size: file.size,
  key: (as) => [...file.key, as],
  read: file.read,
  page: null,
  src: null,
});

const BOX = "size-28";

function SentPicture({ file }: { file: SentFile }) {
  const { t } = useTranslation();
  const save = useSave(file);
  const picture = useOnPhone({ ...sourceOf(file), elsewhere: null });
  if (picture.isError)
    return (
      <View
        accessible
        className={`items-center justify-center gap-2 rounded-xl bg-fill-1 px-3 ${BOX}`}
      >
        <Icon icon={ImageOff} size={16} tone="ink-2" />
        <Text size="caption" tone="ink-2" className="text-center">
          {t("chat.pictureFailed")}
        </Text>
      </View>
    );
  if (!picture.data) return <View className={`rounded-xl bg-fill-1 ${BOX}`} />;
  return (
    <Picture
      src={picture.data}
      alt={file.name}
      name={file.name}
      box={BOX}
      cover
      download={
        <LightboxDownload name={file.name} busy={save.isPending} onDownload={() => save.mutate()} />
      }
    />
  );
}

function SentDocument({ file }: { file: SentFile }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const save = useSave(file);
  const share = (
    <Button
      testID="share"
      variant="primary"
      icon={Share}
      busy={save.isPending}
      onPress={() => save.mutate()}
    >
      {t("phone.files.share")}
    </Button>
  );
  return (
    <>
      <Pressable testID={`sent-${file.name}`} onPress={() => setOpen(true)} className={FILE_CARD}>
        <FileCardContent name={file.name} size={file.size} />
      </Pressable>
      <Sheet open={open} onClose={() => setOpen(false)} title={file.name} footer={share}>
        <View className="px-4 pb-2">
          <FileContent source={{ ...sourceOf(file), elsewhere: null }} />
        </View>
      </Sheet>
    </>
  );
}

/** A picture as its thumbnail, any other file as a card; both open in the app and can be shared. */
export function SentFileView({ file }: { file: SentFile }) {
  return file.picture ? <SentPicture file={file} /> : <SentDocument file={file} />;
}
