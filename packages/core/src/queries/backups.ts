import {
  BACKUP_KEEP_MAX,
  BACKUP_SCHEDULE_SHORTCUTS,
  backupKeepSchema,
  type BackupProblem,
  type BackupStatus,
  type BackupStep,
  type KeptBackup,
} from "@novogent/api/schemas/backups";
import { latinDigits } from "@novogent/api/schemas/fold-text";
import { joinList, useTranslation } from "@novogent/i18n";
import { isDefinedError } from "@orpc/client";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";

import { fileSize } from "../chat/attachments.ts";
import { dateFormat, isZone, readerZone } from "../reader-clock.ts";
import { useApi } from "./api.ts";
import { useAccessStatus } from "./settings.ts";

// The installation's backups, which only its owner sees: the key, the runs and where copies go.

const quietly = { meta: { ownErrorState: true } } as const;

/** Where backups stand. One the night, a Bot or another screen started shows until it ends. */
export function useBackupStatus() {
  const { orpc } = useApi();
  const { owner } = useAccessStatus();
  return useQuery({
    ...orpc.backups.status.queryOptions(),
    enabled: owner,
    retry: 1,
    refetchInterval: ({ state: { data } }) =>
      data?.running || data?.restore?.running ? 3_000 : false,
    ...quietly,
  });
}

/** Keeps the page's status in step with what a change returned. */
function useStatusUpdate() {
  const { orpc } = useApi();
  const queryClient = useQueryClient();
  return (next: BackupStatus) => queryClient.setQueryData(orpc.backups.status.queryKey(), next);
}

/** A backup's or a restore's time as the page writes it, in the person's language. */
export function useBackupDate() {
  const { i18n } = useTranslation();
  return (iso: string) =>
    dateFormat(i18n.language, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
}

/** Follows a backup the owner started here, step by step, until it ends. */
function useBackupRun() {
  const { client, orpc } = useApi();
  const queryClient = useQueryClient();
  const [step, setStep] = useState<BackupStep | null>(null);
  const [problem, setProblem] = useState<BackupProblem | null>(null);
  const running = useRef<AbortController | null>(null);
  useEffect(() => () => running.current?.abort(), []);

  const start = useCallback(async () => {
    if (running.current) return;
    const controller = new AbortController();
    running.current = controller;
    setProblem(null);
    setStep("hermes");
    try {
      const stream = await client.backups.run(undefined, { signal: controller.signal });
      for await (const event of stream) {
        if (event.type === "step") setStep(event.step);
        else {
          if (event.type === "failed") setProblem(event.problem);
          break;
        }
      }
    } catch {
      // The stream broke: the page left or the server went away; the backup goes on there.
    }
    running.current = null;
    setStep(null);
    await queryClient.invalidateQueries({ queryKey: orpc.backups.status.key() });
  }, [client, orpc, queryClient]);

  return { step, problem, start };
}

/**
 * Turning backups on and off, their recovery key and a run now. The key shows once (`shown`) and
 * is kept nowhere else; `replacing` says that backups made so far still need the key before it.
 */
export function useBackupSwitch(status: BackupStatus) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const update = useStatusUpdate();
  const run = useBackupRun();
  const [shown, setShown] = useState<{ key: string; replacing: boolean } | null>(null);
  const failed = () => tell({ tone: "error", text: t("settings.loadError") });
  const newKey = useMutation(
    orpc.backups.newKey.mutationOptions({
      gcTime: 0,
      onSuccess: ({ key }) => setShown({ key, replacing: status.on || status.backups.length > 0 }),
      onError: () => tell({ tone: "error", text: t("settings.backups.key.failed") }),
    }),
  );
  const { reset } = newKey;
  const turnOn = useMutation(
    orpc.backups.turnOn.mutationOptions({
      onSuccess: (next) => {
        update(next);
        setShown(null);
        reset();
        void run.start();
      },
      onError: failed,
    }),
  );
  const turnOff = useMutation(
    orpc.backups.turnOff.mutationOptions({ onSuccess: update, onError: failed }),
  );
  return {
    shown,
    making: newKey.isPending,
    makeKey: () => newKey.mutate(undefined),
    turningOn: turnOn.isPending,
    turnOn: () => turnOn.mutate(undefined),
    turningOff: turnOff.isPending,
    turnOff: () => turnOff.mutate(undefined),
    /** The step a backup is at now, here or anywhere. */
    step: run.step ?? status.running,
    problem: run.problem,
    run: () => void run.start(),
  };
}

/** How near a scheduled backup is when the page says so instead of its time. */
const SOON_MS = 15 * 60_000;

/** The last backup and the next one, as the status rows write them. */
export function useBackupTimes(status: BackupStatus) {
  const { t } = useTranslation();
  const date = useBackupDate();
  const { last, next } = status;
  return {
    last: last
      ? last.name
        ? date(last.at)
        : t("settings.backups.status.failed")
      : t("settings.backups.status.never"),
    next: !next
      ? null
      : new Date(next).getTime() - Date.now() < SOON_MS
        ? t("settings.backups.status.soon")
        : date(next),
  };
}

type BackupNotice = { key: string; tone: "danger" | "warning" | "info"; text: string };

/**
 * What went wrong with the last backup, is missing from it or would lose it; `problem` is of a run
 * just now.
 */
export function useBackupNotices(
  { last, s3, sameVolume }: BackupStatus,
  problem: BackupProblem | null,
): BackupNotice[] {
  const { t } = useTranslation();
  const failed = problem ?? last?.problem ?? null;
  const notices: BackupNotice[] = [];
  if (failed)
    notices.push({ key: "failed", tone: "danger", text: t(`settings.backups.problems.${failed}`) });
  else if (last) {
    if (last.missing.includes("memory"))
      notices.push({ key: "memory", tone: "warning", text: t("settings.backups.missingMemory") });
    if (last.missing.includes("hermesFiles"))
      notices.push({ key: "files", tone: "info", text: t("settings.backups.missingHermesFiles") });
    if (last.missing.includes("memoryElsewhere"))
      notices.push({
        key: "memoryElsewhere",
        tone: "warning",
        text: t("settings.backups.missingMemoryElsewhere"),
      });
  }
  if (sameVolume && !s3)
    notices.push({ key: "sameVolume", tone: "warning", text: t("settings.backups.sameVolume") });
  if (last?.folder === "failed")
    notices.push({ key: "folder", tone: "warning", text: t("settings.backups.folderFailed") });
  if (last?.s3 === "failed")
    notices.push({ key: "s3", tone: "warning", text: t("settings.backups.s3Failed") });
  return notices;
}

/** A kept backup's time and what is in it. */
export function useBackupKeptWords() {
  const { t, i18n } = useTranslation();
  const date = useBackupDate();
  return (backup: KeptBackup) => ({
    when: date(backup.at),
    notes: [
      ...(backup.complete ? [] : [t("settings.backups.kept.incomplete")]),
      fileSize(backup.size, i18n.language),
      ...(backup.memory ? [t("settings.backups.kept.memory")] : []),
      ...(backup.beforeRestore ? [t("settings.backups.kept.beforeRestore")] : []),
    ].join(" · "),
  });
}

/** The folder on the server's computer each backup is also copied into. */
export function useBackupFolder(status: BackupStatus) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const update = useStatusUpdate();
  const [folder, setFolder] = useState(status.folder ?? "");
  const [problem, setProblem] = useState<string | null>(null);
  const save = useMutation(
    orpc.backups.setFolder.mutationOptions({
      onSuccess: (next) => {
        update(next);
        setFolder(next.folder ?? "");
        setProblem(null);
      },
      onError: (error) => {
        if (isDefinedError(error) && error.code === "FOLDER_UNWRITABLE")
          setProblem(t("settings.backups.folder.unwritable"));
        else tell({ tone: "error", text: t("settings.loadError") });
      },
    }),
  );
  const typed = folder.trim();
  return {
    folder,
    setFolder,
    problem,
    busy: save.isPending,
    canSave: typed !== "" && typed !== (status.folder ?? "") && !save.isPending,
    save: () => {
      if (typed) save.mutate({ folder: typed });
    },
    remove: () => save.mutate({ folder: null }),
  };
}

const EMPTY = { endpoint: "", region: "auto", bucket: "", prefix: "", accessKeyId: "" };

/** S3-compatible storage each backup is also uploaded to; the server checks the keys first. */
export function useBackupStorage(status: BackupStatus) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const update = useStatusUpdate();
  const [target, setTarget] = useState(status.s3 ?? EMPTY);
  const [secret, setSecret] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const save = useMutation(
    orpc.backups.setS3.mutationOptions({
      gcTime: 0,
      onSuccess: (next) => {
        update(next);
        setTarget(next.s3 ?? EMPTY);
        setSecret("");
        setProblem(null);
      },
      onError: (error) => {
        const failed = () => tell({ tone: "error", text: t("settings.loadError") });
        if (!isDefinedError(error)) return failed();
        if (error.code === "S3_REFUSED")
          setProblem(
            t("settings.backups.s3.refused", {
              code: error.data.code ?? String(error.data.status),
            }),
          );
        else if (error.code === "S3_UNREACHABLE") setProblem(t("settings.backups.s3.unreachable"));
        else if (error.code === "S3_NEEDS_SECRET") setProblem(t("settings.backups.s3.needsSecret"));
        else failed();
      },
    }),
  );
  // The saved secret goes only where it was given for.
  const kept =
    status.s3 !== null &&
    (["endpoint", "region", "bucket", "accessKeyId"] as const).every(
      (field) => status.s3?.[field] === target[field].trim(),
    );
  const complete =
    [target.endpoint, target.region, target.bucket, target.accessKeyId].every(
      (each) => each.trim() !== "",
    ) &&
    (secret.trim() !== "" || kept);
  return {
    target,
    set: (field: keyof typeof EMPTY, value: string) =>
      setTarget((now) => ({ ...now, [field]: value })),
    secret,
    setSecret,
    kept,
    problem,
    busy: save.isPending,
    canSave: complete && !save.isPending,
    save: () => {
      if (complete)
        save.mutate({
          target: {
            endpoint: target.endpoint.trim(),
            region: target.region.trim(),
            bucket: target.bucket.trim(),
            prefix: target.prefix.trim(),
            accessKeyId: target.accessKeyId.trim(),
            secretAccessKey: secret.trim(),
          },
        });
    },
    remove: () => save.mutate({ target: null }),
  };
}

const SHORTCUTS = Object.entries(BACKUP_SCHEDULE_SHORTCUTS) as [
  keyof typeof BACKUP_SCHEDULE_SHORTCUTS,
  string,
][];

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
  const format = dateFormat(i18n.language, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: isZone(zone) ? zone : readerZone(),
  });
  return (iso: string) => format.format(new Date(iso));
}

/** When backups run: any cron pattern on the server's clock, with shortcuts and its next runs. */
export function useBackupSchedule(status: BackupStatus) {
  const { t, i18n } = useTranslation();
  const { orpc, tell } = useApi();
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
    ...quietly,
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
        else tell({ tone: "error", text: t("settings.loadError") });
      },
    }),
  );
  const checked = typed.length > 0 && settled === typed && !preview.isPlaceholderData;
  const invalid = refused || (checked && preview.data?.valid === false);
  const runs = typed.length > 0 && !invalid ? (preview.data?.runs ?? []) : [];
  const where = t("settings.backups.schedule.hint", { zone: status.zone });
  return {
    schedule,
    set: (value: string) => {
      setSchedule(value);
      setRefused(false);
    },
    shortcuts: SHORTCUTS.map(([name, pattern]) => ({
      name,
      pattern,
      label: t(`settings.backups.schedule.${name}`),
      chosen: typed === pattern,
    })),
    hint:
      runs.length > 0
        ? `${where} ${t("settings.backups.schedule.next", { runs: joinList(runs.map(time), i18n.language) })}`
        : where,
    problem: invalid ? t("settings.backups.schedule.invalid") : null,
    canSave: typed !== "" && !invalid && typed !== status.schedule && !save.isPending,
    save: () => {
      if (typed && !invalid) save.mutate({ schedule: typed });
    },
  };
}

const GB = 1024 ** 3;

/** The limit as the field shows it, in whole gigabytes; empty for none. */
const inGb = (bytes: number | null) =>
  bytes === null ? "" : String(Math.max(1, Math.round(bytes / GB)));

/** How many backups each place keeps and the most room they take, the oldest going first. */
export function useBackupKeep(status: BackupStatus) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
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
      onError: () => tell({ tone: "error", text: t("settings.loadError") }),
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
  return {
    keep,
    setKeep,
    keepProblem:
      typed && value === null ? t("settings.backups.keep.invalid", { max: BACKUP_KEEP_MAX }) : null,
    room,
    setRoom,
    roomProblem: roomValid ? null : t("settings.backups.keep.roomInvalid"),
    canSave: value !== null && roomValid && changed && !save.isPending,
    save: () => {
      if (value !== null && roomValid) save.mutate({ keep: value, maxBytes });
    },
  };
}
