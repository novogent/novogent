import type { BoardColumn } from "@novogent/api/schemas/board";
import { COMPANY_BOT_ID } from "@novogent/api/schemas/bot-id";
import { CARD_ID } from "@novogent/api/schemas/card-id";
import { createFileRoute } from "@tanstack/react-router";

import { BoardScreen, type BoardSearch } from "@/components/board/board";
import { WorkSection } from "@/components/board/work-switch";

// Zod-free like every route's search check, which loads with the shell; the record still fails to
// compile when the columns change.
const COLUMNS: Record<BoardColumn, true> = {
  triage: true,
  todo: true,
  scheduled: true,
  ready: true,
  running: true,
  blocked: true,
  review: true,
  done: true,
};
const isColumn = (value: unknown): value is BoardColumn =>
  typeof value === "string" && Object.hasOwn(COLUMNS, value);
const matching = (value: unknown, pattern: RegExp) =>
  typeof value === "string" && pattern.test(value) ? value : undefined;

export const Route = createFileRoute("/_auth/board/")({
  validateSearch: (search: Record<string, unknown>): BoardSearch => ({
    card: matching(search.card, CARD_ID),
    bot: matching(search.bot, COMPANY_BOT_ID),
    column: isColumn(search.column) ? search.column : undefined,
  }),
  component: BoardRoute,
});

function BoardRoute() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <WorkSection>
      <BoardScreen
        search={search}
        onSearch={(next) =>
          void navigate({ search: (prev) => ({ ...prev, ...next }), replace: true })
        }
      />
    </WorkSection>
  );
}
