import type { BackupStatus } from "@novogent/api/schemas/backups";
import { useBackupKeep, useBackupSchedule } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";

import { TextInput } from "./places";

/** When backups run: any cron pattern on the server's clock, with shortcuts and its next runs. */
export function SchedulePlace({ status }: { status: BackupStatus }) {
  const { t } = useTranslation();
  const { schedule, set, shortcuts, hint, problem, canSave, save } = useBackupSchedule(status);
  return (
    <section aria-labelledby="backup-schedule-title" className="space-y-3">
      <h2 id="backup-schedule-title" className="px-4 text-footnote font-semibold text-ink-2">
        {t("settings.backups.schedule.title")}
      </h2>
      <form
        id="backup-schedule"
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <div
          role="group"
          aria-label={t("settings.backups.schedule.shortcuts")}
          className="flex flex-wrap gap-2 px-4"
        >
          {shortcuts.map(({ name, pattern, label, chosen }) => (
            <Button
              key={name}
              size="sm"
              variant="secondary"
              aria-pressed={chosen}
              data-pattern={pattern}
              onClick={() => set(pattern)}
            >
              {label}
            </Button>
          ))}
        </div>
        <TextInput
          label={t("settings.backups.schedule.label")}
          hint={hint}
          error={problem}
          className="font-mono"
          value={schedule}
          maxLength={120}
          onChange={(event) => set(event.target.value)}
        />
        <Button type="submit" disabled={!canSave}>
          {t("settings.backups.schedule.save")}
        </Button>
      </form>
      <p className="px-4 text-footnote text-pretty text-ink-2">
        {t("settings.backups.schedule.footer")}
      </p>
    </section>
  );
}

/** How many backups each place keeps and the most room they take, the oldest going first. */
export function KeepPlace({ status }: { status: BackupStatus }) {
  const { t } = useTranslation();
  const { keep, setKeep, keepProblem, room, setRoom, roomProblem, canSave, save } =
    useBackupKeep(status);
  return (
    <section aria-labelledby="backup-keep-title" className="space-y-3">
      <h2 id="backup-keep-title" className="px-4 text-footnote font-semibold text-ink-2">
        {t("settings.backups.keep.title")}
      </h2>
      <form
        id="backup-keep"
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <TextInput
          label={t("settings.backups.keep.label")}
          hint={t("settings.backups.keep.hint")}
          error={keepProblem}
          inputMode="numeric"
          className="tabular-nums"
          value={keep}
          maxLength={5}
          onChange={(event) => setKeep(event.target.value)}
        />
        <TextInput
          label={t("settings.backups.keep.roomLabel")}
          hint={t("settings.backups.keep.roomHint")}
          error={roomProblem}
          inputMode="numeric"
          className="tabular-nums"
          value={room}
          maxLength={6}
          onChange={(event) => setRoom(event.target.value)}
        />
        <Button type="submit" disabled={!canSave}>
          {t("settings.backups.keep.save")}
        </Button>
      </form>
    </section>
  );
}
