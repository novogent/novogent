import { createFileRoute } from "@tanstack/react-router";

import { ChannelChatScreen } from "@/components/channel-chats/chat-screen";

export const Route = createFileRoute("/_auth/bots/$botId/conversations/$chatId")({
  component: ConversationRoute,
});

function ConversationRoute() {
  const { botId, chatId } = Route.useParams();
  return <ChannelChatScreen key={`${botId}/${chatId}`} botId={botId} chatId={chatId} />;
}
