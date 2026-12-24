import { useLocalSearchParams } from "expo-router";

import { CardPage } from "@/components/board/card-page";

/** One task of the board. */
export default function CardRoute() {
  const { cardId } = useLocalSearchParams<{ cardId: string }>();
  return <CardPage key={cardId} id={cardId} />;
}
