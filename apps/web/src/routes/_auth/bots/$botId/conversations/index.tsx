import { createFileRoute } from "@tanstack/react-router";

import { ChannelChatsScreen } from "@/components/channel-chats/list-screen";

export const Route = createFileRoute("/_auth/bots/$botId/conversations/")({
  component: ConversationsRoute,
});

function ConversationsRoute() {
  const { botId } = Route.useParams();
  return <ChannelChatsScreen key={botId} botId={botId} />;
}
