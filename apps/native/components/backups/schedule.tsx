import type { BackupStatus } from "@novogent/api/schemas/backups";
import { useBackupKeep, useBackupSchedule } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { View } from "react-native";

import { Place, TextInput } from "./places";

/** When backups run: any cron pattern on the server's clock, with shortcuts and its next runs. */
export function SchedulePlace({ status }: { status: BackupStatus }) {
  const { t } = useTranslation();
  const form = useBackupSchedule(status);
  return (
    <Place
      testID="backup-schedule"
      title={t("settings.backups.schedule.title")}
      footer={t("settings.backups.schedule.footer")}
    >
      <View
        accessibilityLabel={t("settings.backups.schedule.shortcuts")}
        className="flex-row flex-wrap gap-2"
      >
        {form.shortcuts.map(({ name, pattern, label, chosen }) => (
          <Button
            key={name}
            testID={`schedule-${name}`}
            size="sm"
            variant={chosen ? "primary" : "secondary"}
            accessibilityState={{ selected: chosen }}
            onPress={() => form.set(pattern)}
          >
            {label}
          </Button>
        ))}
      </View>
      <TextInput
        testID="backup-schedule-pattern"
        label={t("settings.backups.schedule.label")}
        hint={form.hint}
        error={form.problem}
        value={form.schedule}
        maxLength={120}
        onChangeText={form.set}
      />
      <View className="items-start">
        <Button testID="backup-schedule-save" disabled={!form.canSave} onPress={form.save}>
          {t("settings.backups.schedule.save")}
        </Button>
      </View>
    </Place>
  );
}

/** How many backups each place keeps and the most room they take, the oldest going first. */
export function KeepPlace({ status }: { status: BackupStatus }) {
  const { t } = useTranslation();
  const form = useBackupKeep(status);
  return (
    <Place testID="backup-keep" title={t("settings.backups.keep.title")}>
      <TextInput
        label={t("settings.backups.keep.label")}
        hint={t("settings.backups.keep.hint")}
        error={form.keepProblem}
        inputMode="numeric"
        value={form.keep}
        maxLength={5}
        onChangeText={form.setKeep}
      />
      <TextInput
        label={t("settings.backups.keep.roomLabel")}
        hint={t("settings.backups.keep.roomHint")}
        error={form.roomProblem}
        inputMode="numeric"
        value={form.room}
        maxLength={6}
        onChangeText={form.setRoom}
      />
      <View className="items-start">
        <Button testID="backup-keep-save" disabled={!form.canSave} onPress={form.save}>
          {t("settings.backups.keep.save")}
        </Button>
      </View>
    </Place>
  );
}
