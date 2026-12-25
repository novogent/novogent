import { createFileRoute } from "@tanstack/react-router";

import { BotMailScreen } from "@/components/mail/bot-mail";

export const Route = createFileRoute("/_auth/bots/$botId/mail")({
  component: BotMailRoute,
});

function BotMailRoute() {
  const { botId } = Route.useParams();
  return <BotMailScreen key={botId} botId={botId} />;
}
