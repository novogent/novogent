import { useTranslation } from "@novogent/i18n";

import { NotificationSettings } from "@/components/notifications/settings";
import { SettingsPage } from "@/components/settings/settings-page";

/** Whether this phone gets notifications, and the choices that hold on all the person's devices. */
export default function NotificationsScreen() {
  const { t } = useTranslation();
  return (
    <SettingsPage title={t("notifications.settings.title")}>
      <NotificationSettings />
    </SettingsPage>
  );
}
