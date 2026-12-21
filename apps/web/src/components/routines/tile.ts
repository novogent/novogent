import type { Bot } from "@novogent/api/schemas/bots";
import { routinesNote } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";

import type { BotTileView } from "@/components/bot-page/tiles";
import { orpc } from "@/utils/orpc";

/**
 * The Bot page's routines tile: "2 on", "Paused" (every routine paused, or the company), "None
 * yet", "Needs a look", or "Not running" while Hermes's scheduler is stopped; no note while the
 * routines are unknown.
 */
export function useRoutinesTile(bot: Bot): BotTileView {
  const { t } = useTranslation();
  const list = useQuery({
    ...orpc.routines.list.queryOptions({ input: { botId: bot.id } }),
    meta: { ownErrorState: true },
  });
  const budget = useQuery({
    ...orpc.budget.state.queryOptions(),
    staleTime: 60_000,
    meta: { ownErrorState: true },
  });
  const label = t("routines.tile.label");
  if (!list.data) return { label };
  const note = routinesNote(list.data, Boolean(budget.data?.paused));
  switch (note.kind) {
    case "offline":
      return { label, note: t("routines.tile.offline") };
    case "none":
      return { label, note: t("routines.tile.none") };
    case "notRunning":
      return { label, note: t("routines.tile.notRunning") };
    case "failing":
      return { label, note: t("routines.tile.failing") };
    case "paused":
      return { label, note: t("routines.tile.paused") };
    case "on":
      return { label, note: t("routines.tile.on", { count: note.count }), live: true };
  }
}
