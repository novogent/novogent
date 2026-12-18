import { createFileRoute } from "@tanstack/react-router";

import { CardPage } from "@/components/board/card-page";

export const Route = createFileRoute("/_auth/board/$cardId")({
  component: CardRoute,
});

function CardRoute() {
  const { cardId } = Route.useParams();
  return <CardPage key={cardId} id={cardId} />;
}
