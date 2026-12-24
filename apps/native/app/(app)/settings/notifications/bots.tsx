import { useTranslation } from "@novogent/i18n";
import { Loaded } from "@novogent/ui-native/components/states";

import { BotChoicesList } from "@/components/notifications/bot-choices";
import { CallBotsList } from "@/components/notifications/calls";
import { ChoicesFailed } from "@/components/notifications/settings";
import { useNotificationChoices } from "@/components/notifications/use-choices";
import { SettingsPage } from "@/components/settings/settings-page";

/**
 * How much each Bot tells the person, on every device without its own choices: one level for the
 * Bots they have not chosen for, then each Bot's; and which Bots may call them, once Bots may.
 */
export default function BotNotificationsScreen() {
  const { t } = useTranslation();
  const choices = useNotificationChoices();
  return (
    <SettingsPage
      title={t("notifications.settings.botsTitle")}
      intro={t("notifications.settings.botsIntro")}
    >
      <Loaded query={choices.overview} failed={t("notifications.settings.loadError")}>
        {(data) => (
          <>
            <BotChoicesList
              idPrefix="notifications"
              choices={choices.shown(data.bots)}
              onDefault={(level) => choices.setBotDefault(level)}
              onBot={(botId, level) => choices.setBot(botId, level)}
            />
            <CallBotsList
              calls={choices.shownCalls(data.calls)}
              levels={choices.shown(data.bots)}
              choices={choices}
            />
          </>
        )}
      </Loaded>
      <ChoicesFailed choices={choices} />
    </SettingsPage>
  );
}
