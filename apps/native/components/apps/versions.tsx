import type { AppSummary } from "@novogent/api/schemas/apps";
import { useAppVersions, useRestoreApp } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { Select } from "@novogent/ui-native/components/select";
import { Notice } from "@novogent/ui-native/components/states";
import { History } from "lucide-react-native";
import { View } from "react-native";

import { useBotNames } from "@/components/company/rule-change";

export { useShownVersion } from "@novogent/core/queries";

/** The app's versions by when they were published and by whom, the newest first. */
export function AppVersions({
  app,
  earlier,
  onShow,
  size = "sm",
}: {
  app: AppSummary;
  earlier: string | null;
  onShow: (version: string | null) => void;
  /** `lg` for a page's bar. */
  size?: "sm" | "lg";
}) {
  const { t } = useTranslation();
  const versions = useAppVersions(app, useBotNames());
  if (versions.length === 0) return null;
  return (
    <Select
      label={t("apps.version.title")}
      value={earlier ?? app.version}
      options={versions.map(({ id, label, by }) => ({ value: id, label, detail: by }))}
      onChange={(next) => onShow(next === app.version ? null : next)}
      trigger={(open) => (
        <IconButton
          testID="app-versions"
          icon={History}
          label={t("apps.version.pick", { app: app.title })}
          variant={size === "lg" ? "raised" : "quiet"}
          onPress={open}
        />
      )}
    />
  );
}

/** Over a page kept past a publish for the words typed in it: that it saves no more, and the new one. */
export function NewerVersion({ onOpen }: { onOpen: () => void }) {
  const { t } = useTranslation();
  return (
    <View testID="newer-version" className="pb-3">
      <Notice
        icon={History}
        action={
          <Button testID="open-newer" size="sm" onPress={onOpen}>
            {t("apps.version.openNewer")}
          </Button>
        }
      >
        {t("apps.version.newer")}
      </Notice>
    </View>
  );
}

/** Over an earlier version: what it is, the way back to the newest, and putting this one back. */
export function EarlierVersion({
  app,
  version,
  onNewest,
}: {
  app: AppSummary;
  version: string;
  onNewest: () => void;
}) {
  const { t } = useTranslation();
  const restore = useRestoreApp(app, onNewest);
  return (
    <View testID="earlier-version" className="px-4">
      <Notice
        icon={History}
        action={
          <View className="flex-row flex-wrap gap-2">
            {app.access.publishes ? (
              <Button
                testID="restore-version"
                variant="primary"
                size="sm"
                busy={restore.isPending}
                onPress={() => restore.mutate(version)}
              >
                {t("apps.version.restore")}
              </Button>
            ) : null}
            <Button testID="newest-version" size="sm" onPress={onNewest}>
              {t("apps.version.showNewest")}
            </Button>
          </View>
        }
      >
        {t("apps.version.earlier")}
      </Notice>
    </View>
  );
}
