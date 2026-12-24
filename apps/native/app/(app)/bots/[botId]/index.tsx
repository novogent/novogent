import { TOPIC_ID_PATTERN } from "@novogent/api/schemas/topic-id";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect } from "react";

import { ChatScreen } from "@/components/chat/chat-screen";
import { ChatNotGiven } from "@/components/chat/states";
import { useShell } from "@/components/shell/shell-context";

const TEXT_MAX = 8000;
const SEEK_MAX = 1000;

const said = (value: string | string[] | undefined): string | undefined =>
  typeof value === "string" && value !== "" ? value : undefined;

/**
 * A Bot's chat: its Bot Chat, or the topic `?topic=` names. `?seek=` opens it on a passage a search
 * found, `?row=` at a stored row (a notification's reply), and `?text=` puts text in the message
 * box, never sending it. Another chat is another screen, so nothing of the last one stays in it.
 */
export default function BotChatRoute() {
  const params = useLocalSearchParams();
  const { rows } = useShell().roster;
  const botId = said(params.botId) ?? "";
  const topicId = said(params.topic);
  const topic = topicId && TOPIC_ID_PATTERN.test(topicId) ? topicId : null;
  const rowId = said(params.row);
  const row = rowId && /^\d{1,15}$/.test(rowId) ? Number(rowId) : undefined;
  const seek = said(params.seek);
  const brought = said(params.text);
  const text = brought?.trim() && brought.length <= TEXT_MAX ? brought : undefined;
  // The row is opened once and the text lands in the draft once; coming back does neither again.
  const opened = useCallback(() => router.setParams({ row: undefined }), []);
  useEffect(() => {
    if (brought !== undefined) router.setParams({ text: undefined });
  }, [brought]);

  // A person given only conversations with others opens those, not the Bot's own chat.
  const here = rows.find((each) => each.id === botId);
  if (here && !here.can.message && !(topic && here.can.share)) return <ChatNotGiven row={here} />;
  return (
    <ChatScreen
      key={`${botId}/${topic ?? ""}`}
      botId={botId}
      topic={topic}
      initialText={text}
      openAt={row}
      onOpened={opened}
      seek={seek && seek.length <= SEEK_MAX ? seek : null}
    />
  );
}
