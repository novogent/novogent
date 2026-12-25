import type {
  BackupStatus,
  RestoreEnd,
  RestoreSource,
  RestoreStage,
} from "@novogent/api/schemas/backups";
import {
  type RestoreAnswer as Answer,
  useBackupDate,
  useRestore,
  useRestoreEnd,
  useRestoreForm,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field } from "@novogent/ui/components/field";
import { Select } from "@novogent/ui/components/select";
import { Spinner } from "@novogent/ui/components/spinner";
import { Check, CircleAlert, History, TriangleAlert, Upload } from "lucide-react";
import { useRef, useState } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { ButtonRow, ListGroup, NoteRow, Row, Tile } from "@/components/settings/list";
import { Notice } from "@/components/states";
import { holdPage } from "@/lib/page-hold";
import { client } from "@/utils/orpc";

import { TextInput } from "./places";

/** What a tool said in its own words, folded away: it is technical and English. */
function Said({ text }: { text: string }) {
  const { t } = useTranslation();
  return (
    <details className="mt-2 text-footnote">
      <summary className="flex min-h-11 cursor-pointer items-center font-medium text-ink-2 select-none hover:text-ink">
        {t("settings.backups.restore.hermesSays")}
      </summary>
      <pre className="pb-1 font-mono text-caption break-words whitespace-pre-wrap text-ink-2">
        {text}
      </pre>
    </details>
  );
}

/** How the last restore ended, with the backup that undoes it. */
function LastRestore({ end }: { end: RestoreEnd }) {
  const words = useRestoreEnd(end);
  if (!words) return null;
  const { done, lines, says } = words;
  return (
    <Notice
      id={done ? "backup-restore-done" : "backup-restore-failed"}
      role={done ? "status" : undefined}
      tone={done ? "info" : "danger"}
      icon={done ? <Check /> : <CircleAlert />}
    >
      {lines.map((line, index) => (
        <p key={line} className={index > 0 ? "mt-1" : undefined}>
          {line}
        </p>
      ))}
      {says ? <Said text={says} /> : null}
    </Notice>
  );
}

/**
 * Restoring a backup from the app: the owner picks one the installation lists or uploads a file,
 * gives the recovery key, and follows the restore through Novogent's stop and start. Where no
 * service starts the server again, it says how to restore on the server's computer instead; in a
 * container, that the container has to start again.
 */
export function Restore({ status }: { status: BackupStatus }) {
  const { t } = useTranslation();
  const date = useBackupDate();
  const restore = useRestore(status);
  const [open, setOpen] = useState(false);
  const { away, last, stage, way } = restore;
  if (!status.restore) return null;

  return (
    <>
      <ListGroup
        title={t("settings.backups.restore.title")}
        footer={
          <>
            {t("settings.backups.restore.footer")}
            <span className="mt-1 block">{t("settings.backups.restore.pairing")}</span>
            {way === "restart" ? (
              <span id="backup-restore-container" className="mt-1 block">
                {t("settings.backups.restore.container")}
              </span>
            ) : null}
          </>
        }
      >
        {stage ? (
          <Row
            id="backup-restore-running"
            icon={<Spinner />}
            title={<span role="status">{t(`settings.backups.restore.stages.${stage}`)}</span>}
            wrap
          />
        ) : way === "noService" ? (
          <NoteRow title={t("settings.backups.restore.noService.title")}>
            <span id="backup-restore-no-service">
              {t("settings.backups.restore.noService.body")}
            </span>
          </NoteRow>
        ) : (
          <ButtonRow
            id="backup-restore"
            icon={
              <Tile>
                <History />
              </Tile>
            }
            title={t("settings.backups.restore.start")}
            subtitle={t("settings.backups.restore.startHint")}
            chevron
            onClick={() => setOpen(true)}
          />
        )}
        {last?.outcome === "done" ? (
          <Row title={t("settings.backups.restore.last")} detail={date(last.at)} />
        ) : null}
      </ListGroup>
      {away === "restarting" ? (
        <Notice role="status">{t("settings.backups.restore.restarting")}</Notice>
      ) : away === "signIn" ? (
        <Notice
          id="backup-restore-sign-in"
          tone="warning"
          icon={<TriangleAlert />}
          action={
            <Button size="sm" onClick={() => window.location.reload()}>
              {t("settings.backups.restore.signInAction")}
            </Button>
          }
        >
          {t("settings.backups.restore.signIn")}
        </Notice>
      ) : away === "notBack" ? (
        <Notice
          tone="danger"
          icon={<CircleAlert />}
          action={
            <Button size="sm" onClick={restore.again}>
              {t("common.retry")}
            </Button>
          }
        >
          {t("settings.backups.restore.notBack")}
        </Notice>
      ) : null}
      {restore.ended ? <LastRestore end={restore.ended} /> : null}
      <Sheet
        open={open}
        onOpenChange={setOpen}
        title={t("settings.backups.restore.sheet.title")}
        description={t("settings.backups.restore.sheet.description")}
      >
        <RestoreForm
          stage={restore.asked}
          onStart={(source, key) => restore.start(source, key, () => setOpen(false))}
        />
      </Sheet>
    </>
  );
}

/** The sheet's form: which backup, its recovery key, and what the restore replaces. */
function RestoreForm({
  stage,
  onStart,
}: {
  stage: RestoreStage | null;
  onStart: (source: RestoreSource, key: string) => Promise<Answer>;
}) {
  const { t } = useTranslation();
  const form = useRestoreForm({ client, onStart, hold: holdPage });
  const { busy, options } = form;
  const picker = useRef<HTMLInputElement>(null);

  return (
    <form
      id="backup-restore-form"
      className="space-y-5 pt-1"
      onSubmit={(event) => {
        event.preventDefault();
        form.submit();
      }}
    >
      <div className="space-y-2">
        <Field label={t("settings.backups.restore.sheet.backup")} hint={form.listNote}>
          {({ id, describedBy }) => (
            <Select
              id={id}
              data-action="restore-backup"
              options={options}
              value={form.choice}
              onValueChange={form.choose}
              placeholder={t("settings.backups.restore.sheet.choose")}
              disabled={busy || options.length === 0}
              aria-describedby={describedBy}
            />
          )}
        </Field>
        {form.incomplete ? (
          <p className="text-footnote text-pretty text-ink-2">
            {t("settings.backups.restore.sheet.incomplete")}
          </p>
        ) : null}
        {form.unverified ? (
          <Notice role="status">{t("settings.backups.restore.sheet.checkOnOpen")}</Notice>
        ) : null}
        {form.unread.map((place) => (
          <p key={place} className="text-footnote text-pretty text-ink-2">
            {t(`settings.backups.restore.sheet.unread.${place}`)}
          </p>
        ))}
        <input
          ref={picker}
          type="file"
          accept=".age"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) form.send(file);
          }}
        />
        {form.uploading ? (
          <div className="flex items-center gap-3">
            <p role="status" className="min-w-0 flex-1 text-footnote text-pretty text-ink-2">
              {form.uploading}
            </p>
            <Button size="sm" variant="quiet" onClick={form.cancelUpload}>
              {t("settings.backups.restore.sheet.cancelUpload")}
            </Button>
          </div>
        ) : (
          <Button
            id="backup-restore-upload"
            icon={<Upload aria-hidden />}
            disabled={busy}
            onClick={() => picker.current?.click()}
          >
            {t("settings.backups.restore.sheet.upload")}
          </Button>
        )}
        {form.uploadProblem ? (
          <p role="alert" className="text-footnote text-danger">
            {form.uploadProblem}
          </p>
        ) : null}
      </div>
      <TextInput
        label={t("settings.backups.restore.sheet.key")}
        hint={t("settings.backups.restore.sheet.keyHint")}
        error={form.keyProblem}
        name="recovery-key"
        type="password"
        value={form.key}
        disabled={busy}
        onChange={(event) => form.setKey(event.target.value)}
      />
      <Notice tone="warning" icon={<TriangleAlert />}>
        <p>{t("settings.backups.restore.sheet.warning")}</p>
        <p className="mt-1">{t("settings.backups.restore.pairing")}</p>
      </Notice>
      {form.problem ? (
        <Notice tone="danger" icon={<CircleAlert />}>
          {form.problem}
        </Notice>
      ) : null}
      {busy && stage ? (
        <p role="status" className="text-footnote text-ink-2">
          {t(`settings.backups.restore.stages.${stage}`)}
        </p>
      ) : null}
      <Button
        type="submit"
        variant="primary"
        size="lg"
        className="w-full"
        busy={busy}
        disabled={!form.canSubmit}
      >
        {t("settings.backups.restore.sheet.run")}
      </Button>
    </form>
  );
}
