import { useTranslation } from "@novogent/i18n";
import { createFileRoute } from "@tanstack/react-router";

import { BotChoicesList } from "@/components/notifications/bot-choices";
import { CallBotsList } from "@/components/notifications/calls";
import { useNotificationChoices } from "@/components/notifications/use-choices";
import { SettingsPage } from "@/components/settings/settings-page";
import { Loaded } from "@/components/states";

export const Route = createFileRoute("/_auth/settings/notifications/bots")({
  component: BotNotificationsScreen,
});

/**
 * How much each Bot tells the person, on every device without its own choices: one level for the
 * Bots they have not chosen for, then each Bot's; and which Bots may call them, once Bots may.
 */
function BotNotificationsScreen() {
  const { t } = useTranslation();
  const choices = useNotificationChoices();
  const { overview } = choices;

  return (
    <SettingsPage
      title={t("notifications.settings.botsTitle")}
      intro={t("notifications.settings.botsIntro")}
    >
      <Loaded query={overview} failed={t("notifications.settings.loadError")}>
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
      {choices.failed ? (
        <p role="alert" className="px-4 text-footnote text-danger">
          {t("notifications.settings.failed")}
        </p>
      ) : null}
    </SettingsPage>
  );
}
