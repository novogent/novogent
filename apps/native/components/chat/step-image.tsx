import { chatImageKey, errorCode } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Icon } from "@novogent/ui-native/components/icon";
import { Text } from "@novogent/ui-native/components/text";
import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { ImageOff } from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { Pressable, View } from "react-native";

import { saveBlob } from "@/components/files/shared";
import { Lightbox, LightboxDownload } from "@/components/lightbox";
import { openedFile, useOpenedRound } from "@/lib/temporary-files";

import { useChatFileDownload, useReadChatFile } from "./chat-file";

const nameOf = (path: string) => path.split(/[\\/]/).pop() || path;

/** Why a picture shows no picture: one line in its place, not an empty box. */
function PictureNote({ text }: { text: string }) {
  return (
    <View
      testID="picture-note"
      accessible
      className="max-w-full flex-row items-start gap-2 self-start rounded-lg bg-fill-1 px-3 py-2"
    >
      <View className="pt-0.5">
        <Icon icon={ImageOff} size={16} tone="ink-2" />
      </View>
      <Text size="footnote" tone="ink-2" className="shrink">
        {text}
      </Text>
    </View>
  );
}

/**
 * A picture a step produced, a reply handed over or a person attached, read through the server's
 * picture door into the folder the app lock empties. Pressed, it opens over the screen, with the
 * share sheet to keep it. The door reads only the folders Hermes keeps files in; a picture a step
 * left elsewhere on a computer is a note here.
 */
export function StepImage({
  botId,
  path,
  botName,
  size = "md",
}: {
  botId: string;
  path: string;
  botName: string;
  size?: "sm" | "md";
}) {
  const { t } = useTranslation();
  const download = useChatFileDownload(botId);
  const read = useReadChatFile();
  const round = useOpenedRound();
  const name = nameOf(path);
  const image = useQuery({
    queryKey: [...chatImageKey(botId, path), "phone", round],
    queryFn: async ({ signal }) => {
      const save = saveBlob((stop) => read("image", botId, path, stop));
      return (await openedFile(name, (file) => save(file, signal))).uri;
    },
    staleTime: Number.POSITIVE_INFINITY,
    // The file stays on the phone until the lock, so its address may too.
    gcTime: Number.POSITIVE_INFINITY,
    retry: 1,
    meta: { ownErrorState: true },
  });
  // One box from placeholder to picture or failure: a picture that took its own size on load would
  // move everything above it in a chat that keeps to its newest line. 4:3 is a default chart's shape.
  const box = size === "sm" ? "size-28" : "aspect-4/3 w-72 max-w-full";
  if (image.isError) {
    if (errorCode(image.error) === "NOT_FOUND")
      return <PictureNote text={t("chat.pictureElsewhere", { name })} />;
    return (
      <View
        accessible
        className={`items-center justify-center gap-2 rounded-xl bg-fill-1 px-3 ${box}`}
      >
        <Icon icon={ImageOff} size={16} tone="ink-2" />
        <Text size="footnote" tone="ink-2" className="text-center">
          {t("chat.pictureFailed")}
        </Text>
      </View>
    );
  }
  if (!image.data)
    return (
      <View
        accessible
        accessibilityLabel={t("common.loading")}
        accessibilityState={{ busy: true }}
        className={`rounded-xl bg-fill-1 ${box}`}
      />
    );
  return (
    <Picture
      src={image.data}
      alt={t("chat.picture", { name: botName })}
      name={name}
      box={box}
      cover={size === "sm"}
      download={
        <LightboxDownload
          name={name}
          busy={download.isPending}
          onDownload={() => download.mutate({ door: "image", path, name })}
        />
      }
    />
  );
}

/** A picture in its box that opens over the screen, with a download where the page can give one. */
export function Picture({
  src,
  headers,
  alt,
  name,
  box,
  cover,
  download,
  onError,
}: {
  /** A file on this phone, or an address of the server with the session's `headers`. */
  src: string;
  headers?: Record<string, string>;
  alt: string;
  name: string;
  box: string;
  cover: boolean;
  download?: ReactNode;
  onError?: () => void;
}) {
  const { t } = useTranslation();
  const [full, setFull] = useState(false);
  // The picture library keeps no copy of what came through the session on the phone's disk.
  const shared = { source: { uri: src, headers }, cachePolicy: "memory" } as const;
  return (
    <>
      <Pressable
        testID="picture"
        accessibilityRole="imagebutton"
        accessibilityLabel={alt}
        accessibilityHint={t("common.fullScreen")}
        onPress={() => setFull(true)}
        className={`overflow-hidden rounded-xl bg-elevated shadow-card active:opacity-80 ${box}`}
      >
        <Image
          {...shared}
          onError={onError}
          // The whole picture shows, never enlarged; a photo a person attached fills its square.
          contentFit={cover ? "cover" : "scale-down"}
          style={{ width: "100%", height: "100%" }}
        />
      </Pressable>
      <Lightbox open={full} onClose={() => setFull(false)} title={name} actions={download}>
        <Image
          {...shared}
          accessible
          accessibilityLabel={alt}
          contentFit="contain"
          style={{ width: "100%", height: "100%" }}
        />
      </Lightbox>
    </>
  );
}
