import { useTranslation } from "@novogent/i18n";
import { Switch } from "@novogent/ui/components/switch";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Bell, SlidersHorizontal, Trash2 } from "lucide-react";

import { BotChoicesList } from "@/components/notifications/bot-choices";
import { useNotificationChoices } from "@/components/notifications/use-choices";
import { ButtonRow, LinkRow, ListGroup, Row, Tile } from "@/components/settings/list";
import { SettingsPage } from "@/components/settings/settings-page";
import { Loaded } from "@/components/states";

export const Route = createFileRoute("/_auth/settings/notifications/devices/$device")({
  component: DeviceNotificationsScreen,
});

/**
 * One of the person's devices: whether it gets notes, whether it keeps its own Bot choices or
 * follows theirs, and removing it. This browser's own switch stays on the Notifications page, where
 * turning it on asks the browser first.
 */
function DeviceNotificationsScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { device: id } = Route.useParams();
  const choices = useNotificationChoices();
  const { overview } = choices;
  const device = overview.data?.devices.find((each) => each.id === id);
  const name = device?.label || t("notifications.settings.unknownDevice");
  const pending = choices.pendingDevice?.device === id ? choices.pendingDevice : undefined;
  const enabled = pending?.enabled ?? device?.enabled ?? false;
  const own = pending?.ownBots ?? (device ? device.bots !== null : false);

  // A refused removal stays here, where the failure note says so.
  const remove = async () => {
    const removed = await choices.remove(id).then(
      () => true,
      () => false,
    );
    if (removed) await navigate({ to: "/settings/notifications", replace: true });
  };

  return (
    <SettingsPage title={device ? name : t("notifications.settings.title")}>
      <Loaded query={overview} failed={t("notifications.settings.loadError")}>
        {(data) =>
          !device ? (
            <ListGroup>
              <Row
                id="device-notifications-gone"
                title={t("notifications.settings.deviceGone")}
                wrap
              />
              <LinkRow
                to="/settings/notifications"
                title={t("notifications.settings.backToNotifications")}
              />
            </ListGroup>
          ) : (
            <>
              {device.current ? null : (
                <ListGroup footer={t("notifications.settings.deviceNote")}>
                  <Row
                    id="device-notifications-on"
                    icon={
                      <Tile>
                        <Bell />
                      </Tile>
                    }
                    title={t("notifications.settings.toggle")}
                    trailing={
                      <Switch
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
                  id="device-notifications-own"
                  icon={
                    <Tile>
                      <SlidersHorizontal />
                    </Tile>
                  }
                  title={t("notifications.settings.ownBots")}
                  wrap
                  trailing={
                    <Switch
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
                  <ButtonRow
                    id="device-notifications-remove"
                    onClick={() => void remove()}
                    icon={
                      <Tile>
                        <Trash2 />
                      </Tile>
                    }
                    title={t("notifications.settings.removeLabel", { name })}
                  />
                </ListGroup>
              )}
            </>
          )
        }
      </Loaded>
      {choices.failed ? (
        <p role="alert" className="px-4 text-footnote text-danger">
          {t("notifications.settings.failed")}
        </p>
      ) : null}
    </SettingsPage>
  );
}
