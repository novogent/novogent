import type { BoardCard } from "@novogent/api/schemas/board";
import { useTranslation } from "@novogent/i18n";

const WEEK_MS = 7 * 24 * 60 * 60_000;

/** What the board says of a card that went without a word: nobody touched it for weeks. */
export function useCardNote(): (card: Pick<BoardCard, "untouchedSince">) => string | null {
  const { t } = useTranslation();
  return ({ untouchedSince }) =>
    untouchedSince === undefined
      ? null
      : t("board.untouched.line", {
          count: Math.max(3, Math.floor((Date.now() - untouchedSince) / WEEK_MS)),
        });
}
