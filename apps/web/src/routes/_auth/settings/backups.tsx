import type {
  BackupProblem,
  BackupStatus,
  BackupStep,
  KeptBackup,
} from "@novogent/api/schemas/backups";
import { fileSize } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button, iconButtonVariants } from "@novogent/ui/components/button";
import { Spinner } from "@novogent/ui/components/spinner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { CircleAlert, DatabaseBackup, Download, KeyRound, TriangleAlert } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { FolderPlace, S3Place } from "@/components/backups/places";
import { RecoveryKey } from "@/components/backups/recovery-key";
import { Restore, useDate } from "@/components/backups/restore";
import { KeepPlace, SchedulePlace } from "@/components/backups/schedule";
import { ButtonRow, ListGroup, Row, Tile } from "@/components/settings/list";
import { OwnerOnly } from "@/components/settings/owner-only";
import { SettingsPage } from "@/components/settings/settings-page";
import { EmptyState, Notice } from "@/components/states";
import { SERVER_URL } from "@/lib/server-url";
import { client, orpc } from "@/utils/orpc";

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
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const owner = access.data?.superadmin === true;
  const status = useQuery({
    ...orpc.backups.status.queryOptions(),
    enabled: owner,
    retry: 1,
    // A backup the night or another page started shows its step until it ends, as a restore does.
    refetchInterval: (query) =>
      query.state.data?.running || query.state.data?.restore?.running ? 3_000 : false,
    meta: { ownErrorState: true },
  });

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

/** Follows a backup the owner started here, step by step, until it ends. */
function useBackupRun() {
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
  }, [queryClient]);

  return { step, problem, start };
}

function Backups({ status }: { status: BackupStatus }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [shown, setShown] = useState<{ key: string; replacing: boolean } | null>(null);
  const run = useBackupRun();
  const update = (next: BackupStatus) =>
    queryClient.setQueryData(orpc.backups.status.queryKey(), next);

  const newKey = useMutation(
    orpc.backups.newKey.mutationOptions({
      onSuccess: ({ key }) => setShown({ key, replacing: status.on || status.backups.length > 0 }),
      onError: () => toast.error(t("settings.backups.key.failed")),
    }),
  );
  const turnOn = useMutation(
    orpc.backups.turnOn.mutationOptions({
      onSuccess: (next) => {
        update(next);
        setShown(null);
        void run.start();
      },
      onError: () => toast.error(t("settings.loadError")),
    }),
  );
  const turnOff = useMutation(
    orpc.backups.turnOff.mutationOptions({
      onSuccess: update,
      onError: () => toast.error(t("settings.loadError")),
    }),
  );

  if (shown)
    return (
      <RecoveryKey
        recoveryKey={shown.key}
        replacing={shown.replacing}
        busy={turnOn.isPending}
        onConfirm={() => turnOn.mutate(undefined)}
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
            <Button
              variant="primary"
              disabled={newKey.isPending}
              onClick={() => newKey.mutate(undefined)}
            >
              {t("settings.backups.off.start")}
            </Button>
          }
        >
          {t("settings.backups.off.body")}
        </EmptyState>
        {missingMachines}
        {status.backups.length > 0 ? <Kept status={status} /> : null}
        <Restore status={status} />
        <Moving />
      </>
    );

  return (
    <>
      <Now status={status} step={run.step ?? status.running} onRun={() => void run.start()} />
      {missingMachines}
      <LastNotices status={status} problem={run.problem} />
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
          disabled={newKey.isPending}
          onClick={() => newKey.mutate(undefined)}
        />
      </ListGroup>
      <ListGroup>
        <ButtonRow
          id="backup-turn-off"
          title={<span className="text-danger">{t("settings.backups.turnOff")}</span>}
          disabled={turnOff.isPending}
          onClick={() => turnOff.mutate(undefined)}
        />
      </ListGroup>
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
  step: BackupStep | null;
  onRun: () => void;
}) {
  const { t } = useTranslation();
  const date = useDate();
  const next = status.next && new Date(status.next).getTime() - Date.now() < 15 * 60_000;
  return (
    <ListGroup title={t("settings.backups.status.title")}>
      <Row
        id="backup-last"
        icon={step ? <Spinner /> : undefined}
        title={step ? t(`settings.backups.steps.${step}`) : t("settings.backups.status.last")}
        detail={
          step
            ? undefined
            : status.last?.name
              ? date(status.last.at)
              : status.last
                ? t("settings.backups.status.failed")
                : t("settings.backups.status.never")
        }
        trailing={
          step ? undefined : (
            <Button size="sm" onClick={onRun}>
              {t("settings.backups.status.now")}
            </Button>
          )
        }
      />
      {status.next ? (
        <Row
          title={t("settings.backups.status.next")}
          detail={next ? t("settings.backups.status.soon") : date(status.next)}
        />
      ) : null}
    </ListGroup>
  );
}

function LastNotices({ status, problem }: { status: BackupStatus; problem: BackupProblem | null }) {
  const { t } = useTranslation();
  const last = status.last;
  const failed = problem ?? last?.problem ?? null;
  return (
    <>
      {failed ? (
        <Notice tone="danger" icon={<CircleAlert />}>
          {t(`settings.backups.problems.${failed}`)}
        </Notice>
      ) : null}
      {last && !failed && last.missing.includes("memory") ? (
        <Notice tone="warning" icon={<TriangleAlert />}>
          {t("settings.backups.missingMemory")}
        </Notice>
      ) : null}
      {last && !failed && last.missing.includes("hermesFiles") ? (
        <Notice icon={<TriangleAlert />}>{t("settings.backups.missingHermesFiles")}</Notice>
      ) : null}
      {last?.folder === "failed" ? (
        <Notice tone="warning" icon={<TriangleAlert />}>
          {t("settings.backups.folderFailed")}
        </Notice>
      ) : null}
      {last?.s3 === "failed" ? (
        <Notice tone="warning" icon={<TriangleAlert />}>
          {t("settings.backups.s3Failed")}
        </Notice>
      ) : null}
    </>
  );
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
  const { t, i18n } = useTranslation();
  const date = useDate();
  const when = date(backup.at);
  const notes = [
    ...(backup.complete ? [] : [t("settings.backups.kept.incomplete")]),
    fileSize(backup.size, i18n.language),
    ...(backup.memory ? [t("settings.backups.kept.memory")] : []),
    ...(backup.beforeRestore ? [t("settings.backups.kept.beforeRestore")] : []),
  ];
  return (
    <Row
      title={when}
      subtitle={notes.join(" · ")}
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

function Moving() {
  const { t } = useTranslation();
  return (
    <ListGroup title={t("settings.backups.moving.title")}>
      <li className="px-4 py-3 text-subhead text-pretty">{t("settings.backups.moving.steps")}</li>
    </ListGroup>
  );
}
