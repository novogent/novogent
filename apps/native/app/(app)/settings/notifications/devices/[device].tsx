import { noteDevice } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { Loaded } from "@novogent/ui-native/components/states";
import { Switch } from "@novogent/ui-native/components/switch";
import { useLocalSearchParams } from "expo-router";
import { Bell, SlidersHorizontal, Trash2 } from "lucide-react-native";

import { BotChoicesList } from "@/components/notifications/bot-choices";
import { ChoicesFailed } from "@/components/notifications/settings";
import { useNotificationChoices } from "@/components/notifications/use-choices";
import { SettingsPage } from "@/components/settings/settings-page";
import { backTo } from "@/lib/go";

/**
 * One of the person's devices: whether it gets notes, whether it keeps its own Bot choices or
 * follows theirs, and removing it. This phone's own switch stays on the Notifications page, where
 * turning it on asks the phone first.
 */
export default function DeviceNotificationsScreen() {
  const { t } = useTranslation();
  const { device: id } = useLocalSearchParams<{ device: string }>();
  const choices = useNotificationChoices();
  const { device, enabled, own } = noteDevice(choices, id);
  const name = device?.label || t("notifications.settings.unknownDevice");

  // A refused removal stays here, where the failure note says so.
  const remove = () =>
    void choices.remove(id).then(
      () => backTo("/settings/notifications"),
      () => undefined,
    );

  return (
    <SettingsPage title={device ? name : t("notifications.settings.title")}>
      <Loaded query={choices.overview} failed={t("notifications.settings.loadError")}>
        {(data) =>
          !device ? (
            <ListGroup>
              <Row
                testID="device-notifications-gone"
                title={t("notifications.settings.deviceGone")}
              />
              <Row
                title={t("notifications.settings.backToNotifications")}
                opens
                onPress={() => backTo("/settings/notifications")}
              />
            </ListGroup>
          ) : (
            <>
              {device.current ? null : (
                <ListGroup footer={t("notifications.settings.deviceNote")}>
                  <Row
                    leading={<Tile icon={Bell} />}
                    title={t("notifications.settings.toggle")}
                    trailing={
                      <Switch
                        testID="device-notifications-on"
                        checked={enabled}
                        onCheckedChange={(next) => choices.setDevice(id, { enabled: next })}
                        label={t("notifications.settings.deviceToggle", { name })}
                      />
                    }
                  />
                </ListGroup>
              )}
              <ListGroup
                footer={t(
                  own ? "notifications.settings.ownBotsOn" : "notifications.settings.ownBotsOff",
                )}
              >
                <Row
                  leading={<Tile icon={SlidersHorizontal} />}
                  title={t("notifications.settings.ownBots")}
                  trailing={
                    <Switch
                      testID="device-notifications-own"
                      checked={own}
                      onCheckedChange={(next) => choices.setDevice(id, { ownBots: next })}
                      label={t("notifications.settings.ownBots")}
                    />
                  }
                />
              </ListGroup>
              {own ? (
                <BotChoicesList
                  idPrefix="device-notifications"
                  choices={choices.shown(device.bots ?? data.bots, id)}
                  onDefault={(level) => choices.setBotDefault(level, id)}
                  onBot={(botId, level) => choices.setBot(botId, level, id)}
                />
              ) : null}
              {device.current ? null : (
                <ListGroup>
                  <Row
                    testID="device-notifications-remove"
                    leading={<Tile icon={Trash2} />}
                    title={t("notifications.settings.removeLabel", { name })}
                    danger
                    onPress={remove}
                  />
                </ListGroup>
              )}
            </>
          )
        }
      </Loaded>
      <ChoicesFailed choices={choices} />
    </SettingsPage>
  );
}
