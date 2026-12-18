import type { Bot } from "@novogent/api/schemas/bots";
import { levelOf } from "@novogent/api/schemas/notifications";
import { useTranslation } from "@novogent/i18n";
import { Bell } from "lucide-react";

import { Tile } from "@/components/settings/list";

import { LevelSelect } from "./level-select";
import { useNotificationChoices } from "./use-choices";

/**
 * On a Bot's page: how much the person hears from this Bot. A Bot not chosen for tells at the
 * person's level for other Bots; the choice holds on every device without its own Bot choices.
 */
export function BotNotificationsRow({ bot }: { bot: Bot }) {
  const { t } = useTranslation();
  const choices = useNotificationChoices();
  const { data } = choices.overview;
  const level = data ? levelOf(choices.shown(data.bots), bot.id) : "all";
  return (
    <div id="bot-notifications" className="flex min-h-13 items-center gap-3 card px-4 py-2.5">
      <Tile>
        <Bell strokeWidth={2} />
      </Tile>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-body">{t("notifications.bot.title")}</span>
        <span className="block text-footnote text-pretty text-ink-2">
          {choices.failed
            ? t("notifications.settings.failed")
            : t(
                level === "off"
                  ? "notifications.bot.subtitleOff"
                  : level === "needs"
                    ? "notifications.bot.subtitleNeeds"
                    : "notifications.bot.subtitle",
                { name: bot.name },
              )}
        </span>
      </span>
      <LevelSelect
        id="bot-notifications-level"
        value={level}
        onChange={(next) => choices.setBot(bot.id, next)}
        label={t("notifications.bot.toggle", { name: bot.name })}
        disabled={!data}
      />
    </div>
  );
}
