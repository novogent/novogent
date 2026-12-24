import { fileRefKey } from "@novogent/api/schemas/file-ref";
import { useApi } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Text } from "@novogent/ui-native/components/text";
import { useQuery } from "@tanstack/react-query";
import { createContext, useContext, useEffect } from "react";

import { type FrameSend, LiveFramePage, LiveFramePlaceholder } from "./live-frame";
import { ReplyFiles } from "./reply-files";

/** What a reply's preview or view needs from the chat it sits in. */
export interface PreviewChat {
  botId: string;
  botName: string;
  /**
   * Hands a page's prompt to the Bot as a turn with no message of the person shown; null outside
   * the Bot's chat, where the prompts answer undelivered.
   */
  onSend: FrameSend | null;
  /** Where the page a line names is read, by that name. */
  paths: ReadonlyMap<string, string>;
  /** Whether the Bot hears of the faults of the pages it drew here. */
  reports: boolean;
  /** Grows when a turn ends, so a preview reads its file again after the Bot may have changed it. */
  version: number;
}

const PreviewContext = createContext<PreviewChat | null>(null);
export const PreviewProvider = PreviewContext.Provider;

/** The Bot's chat a reply sits in, or a routine's run read elsewhere; null in a report or a card. */
export const usePreviewChat = () => useContext(PreviewContext);

const START_HEIGHT = 280;

const fileName = (path: string) => path.split("/").filter(Boolean).at(-1) ?? path;

/**
 * A reply's `::preview{file="…"}` line. A page is drawn live in the reply in a closed frame that
 * follows the chat's theme and its content's height, and whose buttons can prompt the Bot; any
 * other file shows as the file a reply hands over. Outside a Bot Chat the line shows its file name.
 */
export function PreviewBlock({ file, height }: { file: string; height: number | null }) {
  const chat = usePreviewChat();
  if (!chat)
    return (
      <Text size="subhead" tone="ink-2">
        {fileName(file)}
      </Text>
    );
  return <PreviewCard chat={chat} file={file} height={height} />;
}

function PreviewCard({
  chat,
  file,
  height,
}: {
  chat: PreviewChat;
  file: string;
  height: number | null;
}) {
  const { t } = useTranslation();
  const { client } = useApi();
  const name = fileName(file);
  const path = chat.paths.get(file);
  const preview = useQuery({
    // The stored reply gives the same page a newer address, which must not draw it from scratch.
    queryKey: ["chat-page", chat.botId, file, path === undefined ? null : fileRefKey(path)],
    queryFn: async ({ signal }) => {
      if (path === undefined) throw new Error("The reply names no such page.");
      return client.files.preview({ botId: chat.botId, path }, { signal });
    },
    meta: { ownErrorState: true },
    retry: false,
  });
  const { refetch } = preview;
  useEffect(() => {
    if (chat.version > 0) void refetch();
  }, [chat.version, path, refetch]);

  if (preview.isPending)
    return (
      <LiveFramePlaceholder
        label={t("chat.preview.opening", { name })}
        height={height ?? START_HEIGHT}
      />
    );
  if (preview.isError || !preview.data)
    return (
      <Text size="footnote" tone="ink-2">
        {t("chat.preview.missing", { name })}
      </Text>
    );
  if (preview.data.kind === "file")
    return <ReplyFiles files={[preview.data.file]} botId={chat.botId} botName={chat.botName} />;
  return (
    <LiveFramePage
      marker={{ "data-preview": preview.data.name }}
      page={preview.data.text}
      css={preview.data.css}
      title={t("chat.preview.title", { name: preview.data.name })}
      caption={preview.data.name}
      start={height ?? START_HEIGHT}
      onSend={chat.onSend}
      drawn={
        chat.reports
          ? {
              botId: chat.botId,
              page: { kind: "file", path: file, version: preview.data.version },
            }
          : null
      }
    />
  );
}
