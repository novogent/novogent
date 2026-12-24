import type { BotChoices, BotNotifyLevel } from "@novogent/api/schemas/notifications";
import { useNoteBots } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { ListSkeleton } from "@novogent/ui-native/components/states";
import { Bot as BotIcon } from "lucide-react-native";

import { BotFace } from "@/components/bot-face";
import { HermesOffline } from "@/components/settings/hermes-offline";

import { LevelSelect } from "./level-select";

/**
 * A set of Bot choices as rows: first the level of every Bot not chosen for (a Bot made later
 * included), then each Bot's own. The person's choices, or one device's; `idPrefix` keeps the two
 * pages' controls apart.
 */
export function BotChoicesList({
  idPrefix,
  choices,
  onDefault,
  onBot,
}: {
  idPrefix: string;
  choices: BotChoices;
  onDefault: (level: BotNotifyLevel) => void;
  onBot: (botId: string, level: BotNotifyLevel) => void;
}) {
  const { t } = useTranslation();
  const bots = useNoteBots();
  return (
    <>
      <ListGroup footer={t("notifications.settings.otherBotsNote")}>
        <Row
          testID={`${idPrefix}-others`}
          leading={<Tile icon={BotIcon} />}
          title={t("notifications.settings.otherBots")}
          trailing={
            <LevelSelect
              id={`${idPrefix}-others-level`}
              value={choices.default}
              onChange={onDefault}
              label={t("notifications.settings.otherBotsToggle")}
            />
          }
        />
      </ListGroup>
      {bots.isPending ? (
        <ListSkeleton rows={3} />
      ) : bots.isError ? (
        <HermesOffline onRetry={() => void bots.refetch()} />
      ) : bots.data.length > 0 ? (
        <ListGroup
          title={t("notifications.settings.bots")}
          footer={t("notifications.settings.botsNote")}
        >
          {bots.data.map((bot) => (
            <Row
              key={bot.id}
              testID={`${idPrefix}-bot-${bot.id}`}
              leading={<BotFace botId={bot.id} hue={hueForBot(bot)} size={28} />}
              title={bot.name}
              subtitle={
                Object.hasOwn(choices.bots, bot.id)
                  ? undefined
                  : t("notifications.settings.likeOthers")
              }
              trailing={
                <LevelSelect
                  id={`${idPrefix}-level-${bot.id}`}
                  value={choices.bots[bot.id] ?? choices.default}
                  onChange={(level) => onBot(bot.id, level)}
                  label={t("notifications.settings.botToggle", { name: bot.name })}
                />
              }
            />
          ))}
        </ListGroup>
      ) : null}
    </>
  );
}
