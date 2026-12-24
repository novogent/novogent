import type { BackupStatus } from "@novogent/api/schemas/backups";
import { useBackupFolder, useBackupStorage } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import type { ComponentProps } from "react";

export function TextInput({
  label,
  hint,
  error,
  ...props
}: Omit<ComponentProps<"input">, "id"> & {
  label: string;
  hint?: string | undefined;
  error?: string | null;
}) {
  return (
    <Field label={label} hint={hint} error={error ?? null}>
      {({ id, describedBy, invalid }) => (
        <Input
          id={id}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          {...props}
        />
      )}
    </Field>
  );
}

/** The folder on the server's computer each backup is also copied into. */
export function FolderPlace({ status }: { status: BackupStatus }) {
  const { t } = useTranslation();
  const { folder, setFolder, problem, busy, canSave, save, remove } = useBackupFolder(status);
  return (
    <section aria-labelledby="backup-folder-title" className="space-y-3">
      <h2 id="backup-folder-title" className="px-4 text-footnote font-semibold text-ink-2">
        {t("settings.backups.folder.title")}
      </h2>
      <form
        id="backup-folder"
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <TextInput
          label={t("settings.backups.folder.label")}
          hint={t("settings.backups.folder.hint")}
          error={problem}
          value={folder}
          maxLength={1024}
          onChange={(event) => setFolder(event.target.value)}
        />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={!canSave}>
            {t("settings.backups.folder.save")}
          </Button>
          {status.folder ? (
            <Button variant="quietDanger" disabled={busy} onClick={remove}>
              {t("settings.backups.folder.remove")}
            </Button>
          ) : null}
        </div>
      </form>
      <p className="px-4 text-footnote text-pretty text-ink-2">
        {t("settings.backups.folder.footer")}
      </p>
    </section>
  );
}

/** S3-compatible storage each backup is also uploaded to; the server checks the keys first. */
export function S3Place({ status }: { status: BackupStatus }) {
  const { t } = useTranslation();
  const { target, secret, setSecret, kept, problem, busy, canSave, save, remove, ...form } =
    useBackupStorage(status);
  const set = (field: keyof typeof target) => (event: { target: { value: string } }) =>
    form.set(field, event.target.value);

  return (
    <section aria-labelledby="backup-s3-title" className="space-y-3">
      <h2 id="backup-s3-title" className="px-4 text-footnote font-semibold text-ink-2">
        {t("settings.backups.s3.title")}
      </h2>
      <form
        id="backup-s3"
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <TextInput
          label={t("settings.backups.s3.endpoint")}
          hint={t("settings.backups.s3.endpointHint")}
          type="url"
          inputMode="url"
          value={target.endpoint}
          maxLength={512}
          onChange={set("endpoint")}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <TextInput
            label={t("settings.backups.s3.bucket")}
            value={target.bucket}
            maxLength={63}
            onChange={set("bucket")}
          />
          <TextInput
            label={t("settings.backups.s3.region")}
            hint={t("settings.backups.s3.regionHint")}
            value={target.region}
            maxLength={64}
            onChange={set("region")}
          />
        </div>
        <TextInput
          label={t("settings.backups.s3.prefix")}
          hint={t("settings.backups.s3.prefixHint")}
          value={target.prefix}
          maxLength={512}
          onChange={set("prefix")}
        />
        <TextInput
          label={t("settings.backups.s3.accessKeyId")}
          value={target.accessKeyId}
          maxLength={256}
          onChange={set("accessKeyId")}
        />
        <TextInput
          label={t("settings.backups.s3.secretAccessKey")}
          hint={kept ? t("settings.backups.s3.secretKept") : undefined}
          error={problem}
          type="password"
          value={secret}
          maxLength={512}
          onChange={(event) => setSecret(event.target.value)}
        />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={!canSave}>
            {t("settings.backups.s3.save")}
          </Button>
          {status.s3 ? (
            <Button variant="quietDanger" disabled={busy} onClick={remove}>
              {t("settings.backups.s3.remove")}
            </Button>
          ) : null}
        </div>
      </form>
      <p className="px-4 text-footnote text-pretty text-ink-2">{t("settings.backups.s3.footer")}</p>
    </section>
  );
}
