import type { BoardCard } from "@novogent/api/schemas/board";
import { useTranslation } from "@novogent/i18n";

const HOUR_MIN = 60;
const WEEK_MS = 7 * 24 * 60 * 60_000;

/**
 * What the board says of a card that went without a word: nobody touched it for weeks, or its run
 * gets no further. `looker` names the Bot that looks at such a run.
 */
export function useCardNote(): (
  card: Pick<BoardCard, "untouchedSince" | "quiet">,
  looker?: string,
) => string | null {
  const { t } = useTranslation();
  const quietFor = (since: number) => {
    const minutes = Math.max(1, Math.floor((Date.now() - since) / 60_000));
    return minutes < 2 * HOUR_MIN
      ? t("board.quiet.minutes", { count: minutes })
      : t("board.quiet.hours", { count: Math.floor(minutes / HOUR_MIN) });
  };
  return ({ untouchedSince, quiet }, looker) => {
    if (quiet) {
      const line = quietFor(quiet.since);
      return looker ? t("board.quiet.looking", { quiet: line, bot: looker }) : line;
    }
    return untouchedSince === undefined
      ? null
      : t("board.untouched.line", {
          count: Math.max(3, Math.floor((Date.now() - untouchedSince) / WEEK_MS)),
        });
  };
}
