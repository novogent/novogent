import { type BoardColumn, boardColumnSchema } from "@novogent/api/schemas/board";
import { COMPANY_BOT_ID } from "@novogent/api/schemas/bot-id";
import { CARD_ID } from "@novogent/api/schemas/card-id";
import { router, useLocalSearchParams } from "expo-router";

import { type BoardSearch, BoardScreen } from "@/components/board/board";

/** The board, with the card, the Bot and the column its address names. */
export default function BoardRoute() {
  const params = useLocalSearchParams<{ card?: string; bot?: string; column?: string }>();
  const column: BoardColumn | undefined = boardColumnSchema.safeParse(params.column).data;
  const search: BoardSearch = {
    ...(params.card && CARD_ID.test(params.card) ? { card: params.card } : {}),
    ...(params.bot && COMPANY_BOT_ID.test(params.bot) ? { bot: params.bot } : {}),
    ...(column ? { column } : {}),
  };
  return <BoardScreen search={search} onSearch={(next) => router.setParams({ ...next })} />;
}
