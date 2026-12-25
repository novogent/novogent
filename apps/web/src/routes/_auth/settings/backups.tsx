import type { BackupProblem, BackupStatus, KeptBackup } from "@novogent/api/schemas/backups";
import {
  useAccessStatus,
  useBackupKeptWords,
  useBackupNotices,
  useBackupStatus,
  useBackupSwitch,
  useBackupTimes,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, iconButtonVariants } from "@novogent/ui/components/button";
import { Spinner } from "@novogent/ui/components/spinner";
import { createFileRoute } from "@tanstack/react-router";
import { CircleAlert, DatabaseBackup, Download, KeyRound, TriangleAlert } from "lucide-react";

import { FolderPlace, S3Place } from "@/components/backups/places";
import { RecoveryKey } from "@/components/backups/recovery-key";
import { Restore } from "@/components/backups/restore";
import { KeepPlace, SchedulePlace } from "@/components/backups/schedule";
import { ButtonRow, ListGroup, Row, Tile } from "@/components/settings/list";
import { OwnerOnly } from "@/components/settings/owner-only";
import { SettingsPage } from "@/components/settings/settings-page";
import { EmptyState, Notice } from "@/components/states";
import { SERVER_URL } from "@/lib/server-url";

export const Route = createFileRoute("/_auth/settings/backups")({
  component: BackupsScreen,
});

/**
 * Backups (plan 6.6): the owner turns backups on with a recovery key they keep, sets when they run
 * (a cron pattern) and how many each place keeps, sees the last and the next one, downloads one,
 * sets the folder and the S3 storage each is copied to, and restores one: a backup the server lists
 * or a file from their device, with the recovery key.
 */
function BackupsScreen() {
  const { t } = useTranslation();
  const access = useAccessStatus();
  const status = useBackupStatus();

  return (
    <SettingsPage title={t("settings.backups.title")} intro={t("settings.backups.intro")}>
      <OwnerOnly access={access} status={status}>
        {(data) =>
          data.available ? (
            <Backups status={data} />
          ) : (
            <EmptyState
              art={
                <Tile>
                  <DatabaseBackup />
                </Tile>
              }
            >
              <p>{t("settings.backups.unavailable")}</p>
              <p id="backups-unavailable-restore" className="mt-2">
                {t("settings.backups.unavailableRestore")}
              </p>
            </EmptyState>
          )
        }
      </OwnerOnly>
    </SettingsPage>
  );
}

function Backups({ status }: { status: BackupStatus }) {
  const { t } = useTranslation();
  const backups = useBackupSwitch(status);
  const { shown } = backups;

  if (shown)
    return (
      <RecoveryKey
        recoveryKey={shown.key}
        replacing={shown.replacing}
        busy={backups.turningOn}
        onConfirm={backups.turnOn}
      />
    );

  const missingMachines = status.last?.missing.includes("machines") ? (
    <Notice tone="warning" role="status" icon={<TriangleAlert />}>
      {t("settings.backups.missingMachines")}
    </Notice>
  ) : null;

  if (!status.on)
    return (
      <>
        <EmptyState
          id="backups-off"
          art={
            <Tile>
              <DatabaseBackup />
            </Tile>
          }
          title={t("settings.backups.off.title")}
          action={
            <Button variant="primary" disabled={backups.making} onClick={backups.makeKey}>
              {t("settings.backups.off.start")}
            </Button>
          }
        >
          {t("settings.backups.off.body")}
        </EmptyState>
        {missingMachines}
        {status.backups.length > 0 ? <Kept status={status} /> : null}
        <Restore status={status} />
        <LeftOut />
        <Moving />
      </>
    );

  return (
    <>
      <Now status={status} step={backups.step} onRun={backups.run} />
      {missingMachines}
      <LastNotices status={status} problem={backups.problem} />
      <Kept status={status} />
      <Restore status={status} />
      <SchedulePlace status={status} />
      <KeepPlace status={status} />
      <FolderPlace status={status} />
      <S3Place status={status} />
      <ListGroup title={t("settings.backups.recovery.title")}>
        <ButtonRow
          id="backup-new-key"
          icon={
            <Tile>
              <KeyRound />
            </Tile>
          }
          title={t("settings.backups.recovery.newKey")}
          subtitle={t("settings.backups.recovery.newKeyHint")}
          disabled={backups.making}
          onClick={backups.makeKey}
        />
      </ListGroup>
      <ListGroup>
        <ButtonRow
          id="backup-turn-off"
          title={<span className="text-danger">{t("settings.backups.turnOff")}</span>}
          disabled={backups.turningOff}
          onClick={backups.turnOff}
        />
      </ListGroup>
      <LeftOut />
      <Moving />
    </>
  );
}

function Now({
  status,
  step,
  onRun,
}: {
  status: BackupStatus;
  step: ReturnType<typeof useBackupSwitch>["step"];
  onRun: () => void;
}) {
  const { t } = useTranslation();
  const { last, next } = useBackupTimes(status);
  return (
    <ListGroup title={t("settings.backups.status.title")}>
      <Row
        id="backup-last"
        icon={step ? <Spinner /> : undefined}
        title={step ? t(`settings.backups.steps.${step}`) : t("settings.backups.status.last")}
        detail={step ? undefined : last}
        trailing={
          step ? undefined : (
            <Button size="sm" onClick={onRun}>
              {t("settings.backups.status.now")}
            </Button>
          )
        }
      />
      {next ? <Row title={t("settings.backups.status.next")} detail={next} /> : null}
    </ListGroup>
  );
}

function LastNotices({ status, problem }: { status: BackupStatus; problem: BackupProblem | null }) {
  return useBackupNotices(status, problem).map(({ key, tone, text }) => (
    <Notice key={key} tone={tone} icon={tone === "danger" ? <CircleAlert /> : <TriangleAlert />}>
      {text}
    </Notice>
  ));
}

function Kept({ status }: { status: BackupStatus }) {
  const { t } = useTranslation();
  return (
    <ListGroup
      title={t("settings.backups.kept.title")}
      footer={t("settings.backups.kept.footer", {
        location: status.location ?? "",
        count: status.keep,
      })}
    >
      {status.backups.length === 0 ? (
        <Row title={t("settings.backups.kept.none")} wrap />
      ) : (
        status.backups.map((backup) => <KeptRow key={backup.name} backup={backup} />)
      )}
    </ListGroup>
  );
}

function KeptRow({ backup }: { backup: KeptBackup }) {
  const { t } = useTranslation();
  const { when, notes } = useBackupKeptWords()(backup);
  return (
    <Row
      title={when}
      subtitle={notes}
      wrap={!backup.complete}
      trailing={
        <a
          href={`${SERVER_URL}/api/backups/${encodeURIComponent(backup.name)}`}
          download={backup.name}
          aria-label={t("settings.backups.kept.download", { date: when })}
          className={iconButtonVariants({ variant: "quiet", size: "md" })}
        >
          <Download aria-hidden />
        </a>
      }
    />
  );
}

/** What no backup holds, so nobody counts on it after a restore. */
function LeftOut() {
  const { t } = useTranslation();
  return (
    <ListGroup title={t("settings.backups.leftOut.title")}>
      {(["signIns", "downloads", "memory"] as const).map((part) => (
        <li
          key={part}
          data-left-out={part}
          className="px-4 py-3 text-subhead text-pretty not-first:separator-t"
        >
          {t(`settings.backups.leftOut.${part}`)}
        </li>
      ))}
    </ListGroup>
  );
}

function Moving() {
  const { t } = useTranslation();
  return (
    <ListGroup title={t("settings.backups.moving.title")}>
      <li className="px-4 py-3 text-subhead text-pretty">{t("settings.backups.moving.steps")}</li>
    </ListGroup>
  );
}
