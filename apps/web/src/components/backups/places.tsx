import type { BackupStatus } from "@novogent/api/schemas/backups";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { isDefinedError } from "@orpc/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type ComponentProps } from "react";
import { toast } from "sonner";

import { orpc } from "@/utils/orpc";

/** Keeps the page's status in step with what a change returned. */
export function useStatusUpdate() {
  const queryClient = useQueryClient();
  return (next: BackupStatus) => queryClient.setQueryData(orpc.backups.status.queryKey(), next);
}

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
        else toast.error(t("settings.loadError"));
      },
    }),
  );
  const changed = folder.trim() !== (status.folder ?? "");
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
          if (folder.trim()) save.mutate({ folder: folder.trim() });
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
          <Button type="submit" disabled={!changed || !folder.trim() || save.isPending}>
            {t("settings.backups.folder.save")}
          </Button>
          {status.folder ? (
            <Button
              variant="quietDanger"
              disabled={save.isPending}
              onClick={() => save.mutate({ folder: null })}
            >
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

const EMPTY = { endpoint: "", region: "auto", bucket: "", prefix: "", accessKeyId: "" };

/** S3-compatible storage each backup is also uploaded to; the server checks the keys first. */
export function S3Place({ status }: { status: BackupStatus }) {
  const { t } = useTranslation();
  const update = useStatusUpdate();
  const [target, setTarget] = useState(status.s3 ?? EMPTY);
  const [secret, setSecret] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const save = useMutation(
    orpc.backups.setS3.mutationOptions({
      onSuccess: (next) => {
        update(next);
        setTarget(next.s3 ?? EMPTY);
        setSecret("");
        setProblem(null);
      },
      onError: (error) => {
        if (!isDefinedError(error)) return void toast.error(t("settings.loadError"));
        if (error.code === "S3_REFUSED")
          setProblem(
            t("settings.backups.s3.refused", {
              code: error.data.code ?? String(error.data.status),
            }),
          );
        else if (error.code === "S3_UNREACHABLE") setProblem(t("settings.backups.s3.unreachable"));
        else if (error.code === "S3_NEEDS_SECRET") setProblem(t("settings.backups.s3.needsSecret"));
        else toast.error(t("settings.loadError"));
      },
    }),
  );
  const set = (field: keyof typeof EMPTY) => (event: { target: { value: string } }) =>
    setTarget((now) => ({ ...now, [field]: event.target.value }));
  // The saved secret goes only where it was given for.
  const kept =
    status.s3 !== null &&
    (["endpoint", "region", "bucket", "accessKeyId"] as const).every(
      (field) => status.s3?.[field] === target[field].trim(),
    );
  const complete =
    target.endpoint.trim() &&
    target.region.trim() &&
    target.bucket.trim() &&
    target.accessKeyId.trim() &&
    (secret.trim() || kept);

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
          <Button type="submit" disabled={!complete || save.isPending}>
            {t("settings.backups.s3.save")}
          </Button>
          {status.s3 ? (
            <Button
              variant="quietDanger"
              disabled={save.isPending}
              onClick={() => save.mutate({ target: null })}
            >
              {t("settings.backups.s3.remove")}
            </Button>
          ) : null}
        </div>
      </form>
      <p className="px-4 text-footnote text-pretty text-ink-2">{t("settings.backups.s3.footer")}</p>
    </section>
  );
}
