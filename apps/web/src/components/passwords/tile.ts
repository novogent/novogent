import type { Bot } from "@novogent/api/schemas/bots";
import { passwordsTileNote } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";

import type { BotTileView } from "@/components/bot-page/tiles";
import { orpc } from "@/utils/orpc";

/** The Bot page's Passwords tile: how many logins, cards and addresses the Bot has. */
export function usePasswordsTile(bot: Bot): BotTileView {
  const { t } = useTranslation();
  const summary = useQuery({
    ...orpc.passwords.summary.queryOptions({ input: { botId: bot.id } }),
    meta: { ownErrorState: true },
  });
  const label = t("passwords.tile.label");
  if (summary.isError) return { label, note: t("passwords.tile.error") };
  if (!summary.data) return { label };
  const note = passwordsTileNote(summary.data);
  return note.key === "passwords.tile.saved"
    ? { label, note: t(note.key, { count: note.count }) }
    : { label, note: t(note.key) };
}
