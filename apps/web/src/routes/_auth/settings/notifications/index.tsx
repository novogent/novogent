import { useTranslation } from "@novogent/i18n";
import { createFileRoute } from "@tanstack/react-router";

import { NotificationSettings } from "@/components/notifications/settings";
import { SettingsPage } from "@/components/settings/settings-page";

export const Route = createFileRoute("/_auth/settings/notifications/")({
  component: NotificationsScreen,
});

/** Whether this browser gets notifications, and the choices that hold on all the person's devices. */
function NotificationsScreen() {
  const { t } = useTranslation();
  return (
    <SettingsPage title={t("notifications.settings.title")}>
      <NotificationSettings />
    </SettingsPage>
  );
}
