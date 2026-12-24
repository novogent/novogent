import type { Bot } from "@novogent/api/schemas/bots";
import { useBotNote } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { Bell } from "lucide-react-native";

import { LevelSelect } from "./level-select";
import { useNotificationChoices } from "./use-choices";

/**
 * On a Bot's page: how much the person hears from this Bot. A Bot not chosen for tells at the
 * person's level for other Bots; the choice holds on every device without its own Bot choices.
 */
export function BotNotificationsRow({ bot }: { bot: Bot }) {
  const { t } = useTranslation();
  const choices = useNotificationChoices();
  const { level, line, ready } = useBotNote(choices, bot);
  return (
    <ListGroup>
      <Row
        testID="bot-notifications"
        leading={<Tile icon={Bell} />}
        title={t("notifications.bot.title")}
        subtitle={line}
        trailing={
          <LevelSelect
            id="bot-notifications-level"
            value={level}
            onChange={(next) => choices.setBot(bot.id, next)}
            label={t("notifications.bot.toggle", { name: bot.name })}
            disabled={!ready}
          />
        }
      />
    </ListGroup>
  );
}
