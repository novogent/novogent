import type { BotChoices, BotNotifyLevel } from "@novogent/api/schemas/notifications";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { useQuery } from "@tanstack/react-query";
import { Bot as BotIcon } from "lucide-react";

import { BotFace } from "@/components/bot-face";
import { HermesOffline } from "@/components/settings/hermes-offline";
import { ListGroup, Row, Tile } from "@/components/settings/list";
import { ListSkeleton } from "@/components/states";
import { orpc } from "@/utils/orpc";

import { LevelSelect } from "./level-select";

/**
 * A set of Bot choices as rows: first the level of every Bot not chosen for (a Bot made later
 * included), then each Bot's own. The person's choices, or one device's; `idPrefix` keeps the two
 * pages' controls apart. The others' control is not named `-level-default`: that is the id of the
 * control of the Bot whose profile is `default`.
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
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });

  return (
    <>
      <ListGroup footer={t("notifications.settings.otherBotsNote")}>
        <Row
          id={`${idPrefix}-others`}
          icon={
            <Tile>
              <BotIcon />
            </Tile>
          }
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
        <ListSkeleton label={t("common.loading")} rows={3} />
      ) : bots.isError ? (
        <HermesOffline onRetry={() => void bots.refetch()} />
      ) : bots.data.length > 0 ? (
        <ListGroup
          title={t("notifications.settings.bots")}
          footer={t("notifications.settings.botsNote")}
        >
          {bots.data.map((bot) => {
            const chosen = Object.hasOwn(choices.bots, bot.id);
            return (
              <Row
                key={bot.id}
                id={`${idPrefix}-bot-${bot.id}`}
                icon={<BotFace botId={bot.id} hue={hueForBot(bot)} size={28} />}
                title={bot.name}
                subtitle={chosen ? undefined : t("notifications.settings.likeOthers")}
                trailing={
                  <LevelSelect
                    id={`${idPrefix}-level-${bot.id}`}
                    value={choices.bots[bot.id] ?? choices.default}
                    onChange={(level) => onBot(bot.id, level)}
                    label={t("notifications.settings.botToggle", { name: bot.name })}
                  />
                }
              />
            );
          })}
        </ListGroup>
      ) : null}
    </>
  );
}
