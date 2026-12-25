import { usePreviewChat, usePreviewPage, type PreviewChat } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { useMemo } from "react";

import { LiveFramePage, LiveFramePlaceholder } from "./live-frame";
import { ReplyFiles } from "./reply-files";

export { PreviewProvider, usePreviewChat, type PreviewChat } from "@novogent/core/queries";

const START_HEIGHT = 280;

const fileName = (path: string) => path.split("/").filter(Boolean).at(-1) ?? path;

/**
 * A reply's `::preview{file="…"}` line. A page is drawn live in the reply in a closed frame that
 * follows the chat's theme and its content's height, and whose buttons can prompt the Bot; any
 * other file shows as the file a reply hands over. Outside a Bot Chat the line shows its file name.
 */
export function PreviewBlock({ file, height }: { file: string; height: number | null }) {
  const chat = usePreviewChat();
  if (!chat) return <p className="text-subhead text-ink-2">{fileName(file)}</p>;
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
  const name = fileName(file);
  const preview = usePreviewPage(chat, file);
  const mark = useMemo(
    () => ({ file: { kind: "preview" as const, path: file }, name, at: null, size: null }),
    [file, name],
  );

  if (preview.isPending)
    return (
      <LiveFramePlaceholder
        label={t("chat.preview.opening", { name })}
        height={height ?? START_HEIGHT}
      />
    );
  if (preview.isError || !preview.data)
    return <p className="text-footnote text-ink-2">{t("chat.preview.missing", { name })}</p>;
  if (preview.data.kind === "file")
    return <ReplyFiles files={[preview.data.file]} botId={chat.botId} botName={chat.botName} />;
  return (
    <LiveFramePage
      marker={{ "data-preview": preview.data.name }}
      page={preview.data.text}
      css={preview.data.css}
      title={t("chat.preview.title", { name: preview.data.name })}
      caption={<span dir="ltr">{preview.data.name}</span>}
      start={height ?? START_HEIGHT}
      onSend={chat.onSend}
      mark={mark}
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
