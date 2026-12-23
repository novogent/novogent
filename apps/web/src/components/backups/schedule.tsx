import type { BackupStatus } from "@novogent/api/schemas/backups";
import {
  BACKUP_KEEP_MAX,
  BACKUP_SCHEDULE_SHORTCUTS,
  backupKeepSchema,
} from "@novogent/api/schemas/backups";
import { latinDigits } from "@novogent/api/schemas/fold-text";
import { dateFormat, isZone, readerZone } from "@novogent/core";
import { joinList, useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { isDefinedError } from "@orpc/client";
import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { orpc } from "@/utils/orpc";

import { TextInput, useStatusUpdate } from "./places";

const SHORTCUTS = Object.entries(BACKUP_SCHEDULE_SHORTCUTS) as [
  keyof typeof BACKUP_SCHEDULE_SHORTCUTS,
  string,
][];

/** The limit as the field shows it, in whole gigabytes; empty for none. */
const inGb = (bytes: number | null) =>
  bytes === null ? "" : String(Math.max(1, Math.round(bytes / GB)));

/** The text once the owner stopped typing for a moment, so the preview asks once per pause. */
function useSettled(value: string): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), 300);
    return () => clearTimeout(timer);
  }, [value]);
  return settled;
}

/** Times as the server's clock reads them, so they match the hours written in the pattern. */
function useServerTime(zone: string) {
  const { i18n } = useTranslation();
  const options: Intl.DateTimeFormatOptions = {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  };
  const format = dateFormat(i18n.language, {
    ...options,
    timeZone: isZone(zone) ? zone : readerZone(),
  });
  return (iso: string) => format.format(new Date(iso));
}

/** When backups run: any cron pattern on the server's clock, with shortcuts and its next runs. */
export function SchedulePlace({ status }: { status: BackupStatus }) {
  const { t, i18n } = useTranslation();
  const update = useStatusUpdate();
  const time = useServerTime(status.zone);
  const [schedule, setSchedule] = useState(status.schedule);
  const [refused, setRefused] = useState(false);
  const typed = schedule.trim();
  const settled = useSettled(typed);
  const preview = useQuery({
    ...orpc.backups.previewSchedule.queryOptions({ input: { schedule: settled } }),
    enabled: settled.length > 0,
    placeholderData: keepPreviousData,
    meta: { ownErrorState: true },
  });
  const save = useMutation(
    orpc.backups.setSchedule.mutationOptions({
      onSuccess: (next) => {
        update(next);
        setSchedule(next.schedule);
        setRefused(false);
      },
      onError: (error) => {
        if (isDefinedError(error) && error.code === "BAD_SCHEDULE") setRefused(true);
        else toast.error(t("settings.loadError"));
      },
    }),
  );
  const checked = typed.length > 0 && settled === typed && !preview.isPlaceholderData;
  const invalid = refused || (checked && preview.data?.valid === false);
  const runs = typed.length > 0 && !invalid ? (preview.data?.runs ?? []) : [];
  const where = t("settings.backups.schedule.hint", { zone: status.zone });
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
          if (typed && !invalid) save.mutate({ schedule: typed });
        }}
      >
        <div
          role="group"
          aria-label={t("settings.backups.schedule.shortcuts")}
          className="flex flex-wrap gap-2 px-4"
        >
          {SHORTCUTS.map(([name, pattern]) => (
            <Button
              key={name}
              size="sm"
              variant="secondary"
              aria-pressed={typed === pattern}
              data-pattern={pattern}
              onClick={() => {
                setSchedule(pattern);
                setRefused(false);
              }}
            >
              {t(`settings.backups.schedule.${name}`)}
            </Button>
          ))}
        </div>
        <TextInput
          label={t("settings.backups.schedule.label")}
          hint={
            runs.length > 0
              ? `${where} ${t("settings.backups.schedule.next", { runs: joinList(runs.map(time), i18n.language) })}`
              : where
          }
          error={invalid ? t("settings.backups.schedule.invalid") : null}
          className="font-mono"
          value={schedule}
          maxLength={120}
          onChange={(event) => {
            setSchedule(event.target.value);
            setRefused(false);
          }}
        />
        <Button
          type="submit"
          disabled={!typed || invalid || typed === status.schedule || save.isPending}
        >
          {t("settings.backups.schedule.save")}
        </Button>
      </form>
      <p className="px-4 text-footnote text-pretty text-ink-2">
        {t("settings.backups.schedule.footer")}
      </p>
    </section>
  );
}

const GB = 1024 ** 3;

/** How many backups each place keeps and the most room they take, the oldest going first. */
export function KeepPlace({ status }: { status: BackupStatus }) {
  const { t } = useTranslation();
  const update = useStatusUpdate();
  const [keep, setKeep] = useState(String(status.keep));
  const [room, setRoom] = useState(inGb(status.maxBytes));
  const save = useMutation(
    orpc.backups.setKeep.mutationOptions({
      onSuccess: (next) => {
        update(next);
        setKeep(String(next.keep));
        setRoom(inGb(next.maxBytes));
      },
      onError: () => toast.error(t("settings.loadError")),
    }),
  );
  const typed = latinDigits(keep.trim());
  const parsed = /^\d+$/.test(typed) ? backupKeepSchema.safeParse(Number(typed)) : null;
  const value = parsed?.success ? parsed.data : null;
  const typedRoom = latinDigits(room.trim());
  const roomValid = typedRoom === "" || /^[1-9]\d*$/.test(typedRoom);
  // An untouched field sends what is set, which a Bot may have set to a part of a gigabyte.
  const maxBytes =
    typedRoom === inGb(status.maxBytes)
      ? status.maxBytes
      : typedRoom === ""
        ? null
        : Number(typedRoom) * GB;
  const changed = value !== status.keep || maxBytes !== status.maxBytes;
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
          if (value !== null && roomValid) save.mutate({ keep: value, maxBytes });
        }}
      >
        <TextInput
          label={t("settings.backups.keep.label")}
          hint={t("settings.backups.keep.hint")}
          error={
            typed && value === null
              ? t("settings.backups.keep.invalid", { max: BACKUP_KEEP_MAX })
              : null
          }
          inputMode="numeric"
          className="tabular-nums"
          value={keep}
          maxLength={5}
          onChange={(event) => setKeep(event.target.value)}
        />
        <TextInput
          label={t("settings.backups.keep.roomLabel")}
          hint={t("settings.backups.keep.roomHint")}
          error={roomValid ? null : t("settings.backups.keep.roomInvalid")}
          inputMode="numeric"
          className="tabular-nums"
          value={room}
          maxLength={6}
          onChange={(event) => setRoom(event.target.value)}
        />
        <Button type="submit" disabled={value === null || !roomValid || !changed || save.isPending}>
          {t("settings.backups.keep.save")}
        </Button>
      </form>
    </section>
  );
}
