import type {
  BackupStatus,
  RestoreEnd,
  RestoreSource,
  RestoreStage,
} from "@novogent/api/schemas/backups";
import {
  type RestoreAnswer,
  useBackupDate,
  useRestore,
  useRestoreEnd,
  useRestoreForm,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { Select } from "@novogent/ui-native/components/select";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Notice } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import {
  Check,
  CircleAlert,
  History,
  Info,
  RefreshCw,
  TriangleAlert,
  Upload,
} from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";

import { Folded, NoteRow, Spinner } from "@/components/settings/server-parts";
import { useSession } from "@/lib/session";
import { removeTemporary } from "@/lib/temporary-files";
import { useFileSources, useUploadClient } from "@/lib/upload";

import { TextInput } from "./places";

/** How the last restore ended, with the backup that undoes it. */
function LastRestore({ end }: { end: RestoreEnd }) {
  const { t } = useTranslation();
  const words = useRestoreEnd(end);
  if (!words) return null;
  return (
    <View testID={words.done ? "backup-restore-done" : "backup-restore-failed"} className="gap-2">
      <Notice tone={words.done ? "info" : "danger"} icon={words.done ? Check : CircleAlert}>
        {words.lines.join("\n")}
      </Notice>
      {words.says ? (
        <Folded label={t("settings.backups.restore.hermesSays")} text={words.says} />
      ) : null}
    </View>
  );
}

/**
 * Restoring a backup from the app: the owner picks one the installation lists or uploads a file,
 * gives the recovery key, and follows the restore through Novogent's stop and start. Where no
 * service starts the server again, it says how to restore on the server's computer instead.
 */
export function Restore({ status }: { status: BackupStatus }) {
  const { t } = useTranslation();
  const date = useBackupDate();
  const { reread } = useSession();
  const restore = useRestore(status);
  const [open, setOpen] = useState(false);
  const { away, last, stage, way } = restore;
  if (!status.restore) return null;
  return (
    <>
      <ListGroup
        title={t("settings.backups.restore.title")}
        footer={`${t("settings.backups.restore.footer")}\n${t("settings.backups.restore.pairing")}`}
      >
        {stage ? (
          <Row
            testID="backup-restore-running"
            leading={<Spinner />}
            title={t(`settings.backups.restore.stages.${stage}`)}
          />
        ) : way === "noService" ? (
          <NoteRow
            testID="backup-restore-no-service"
            title={t("settings.backups.restore.noService.title")}
          >
            {t("settings.backups.restore.noService.body")}
          </NoteRow>
        ) : (
          <Row
            testID="backup-restore"
            leading={<Tile icon={History} />}
            title={t("settings.backups.restore.start")}
            subtitle={t("settings.backups.restore.startHint")}
            opens
            onPress={() => setOpen(true)}
          />
        )}
        {last?.outcome === "done" ? (
          <Row title={t("settings.backups.restore.last")} detail={date(last.at)} />
        ) : null}
      </ListGroup>
      {away === "restarting" ? (
        <Notice icon={RefreshCw}>{t("settings.backups.restore.restarting")}</Notice>
      ) : away === "signIn" ? (
        <Notice
          tone="warning"
          icon={TriangleAlert}
          action={
            <Button testID="backup-restore-sign-in" size="sm" onPress={reread}>
              {t("settings.backups.restore.signInAction")}
            </Button>
          }
        >
          {t("settings.backups.restore.signIn")}
        </Notice>
      ) : away === "notBack" ? (
        <Notice
          tone="danger"
          icon={CircleAlert}
          action={
            <Button size="sm" onPress={restore.again}>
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
        onClose={() => setOpen(false)}
        title={t("settings.backups.restore.sheet.title")}
      >
        <RestoreForm
          stage={restore.asked}
          onStart={async (source, key) => {
            const answer = await restore.start(source, key);
            if (answer === "started") setOpen(false);
            return answer;
          }}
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
  onStart: (source: RestoreSource, key: string) => Promise<RestoreAnswer>;
}) {
  const { t } = useTranslation();
  const form = useRestoreForm({ client: useUploadClient(), onStart });
  // The picked backup stays on the phone only while it goes; the server keeps what arrived.
  const picked = useRef<string | null>(null);
  const drop = () => {
    if (picked.current) removeTemporary(picked.current);
    picked.current = null;
  };
  useEffect(() => drop, []);
  const { documents } = useFileSources(([file, ...rest]) => {
    for (const each of rest) removeTemporary(each.uri);
    drop();
    if (!file) return;
    picked.current = file.uri;
    form.send(file);
  });
  const { busy } = form;

  return (
    <View testID="backup-restore-form" className="gap-4 px-5 pb-2">
      <Text size="subhead" tone="ink-2">
        {t("settings.backups.restore.sheet.description")}
      </Text>
      <View className="gap-2">
        <Select
          testID="restore-backup"
          label={t("settings.backups.restore.sheet.backup")}
          options={form.options}
          value={form.choice}
          onChange={form.choose}
          placeholder={t("settings.backups.restore.sheet.choose")}
          disabled={busy || form.options.length === 0}
        />
        {form.listNote ? <Aside>{form.listNote}</Aside> : null}
        {form.incomplete ? <Aside>{t("settings.backups.restore.sheet.incomplete")}</Aside> : null}
        {form.unverified ? (
          <Notice icon={Info}>{t("settings.backups.restore.sheet.checkOnOpen")}</Notice>
        ) : null}
        {form.unread.map((place) => (
          <Aside key={place}>{t(`settings.backups.restore.sheet.unread.${place}`)}</Aside>
        ))}
        {form.uploading ? (
          <View className="flex-row items-center gap-3">
            <Text size="footnote" tone="ink-2" accessibilityLiveRegion="polite" className="flex-1">
              {form.uploading}
            </Text>
            <Button size="sm" onPress={form.cancelUpload}>
              {t("settings.backups.restore.sheet.cancelUpload")}
            </Button>
          </View>
        ) : (
          <View className="items-start">
            <Button
              testID="backup-restore-upload"
              icon={Upload}
              disabled={busy}
              onPress={() => void documents()}
            >
              {t("settings.backups.restore.sheet.upload")}
            </Button>
          </View>
        )}
        {form.uploadProblem ? (
          <Text size="footnote" tone="danger" accessibilityRole="alert">
            {form.uploadProblem}
          </Text>
        ) : null}
      </View>
      <TextInput
        testID="restore-key"
        label={t("settings.backups.restore.sheet.key")}
        hint={t("settings.backups.restore.sheet.keyHint")}
        error={form.keyProblem}
        secureTextEntry
        editable={!busy}
        value={form.key}
        onChangeText={form.setKey}
        returnKeyType="done"
      />
      <Notice tone="warning" icon={TriangleAlert}>
        {`${t("settings.backups.restore.sheet.warning")}\n${t("settings.backups.restore.pairing")}`}
      </Notice>
      {form.problem ? (
        <Notice tone="danger" icon={CircleAlert}>
          {form.problem}
        </Notice>
      ) : null}
      {busy && stage ? (
        <Text size="footnote" tone="ink-2" accessibilityLiveRegion="polite">
          {t(`settings.backups.restore.stages.${stage}`)}
        </Text>
      ) : null}
      <Button
        testID="restore-run"
        variant="primary"
        size="lg"
        busy={busy}
        disabled={!form.canSubmit}
        onPress={form.submit}
      >
        {t("settings.backups.restore.sheet.run")}
      </Button>
    </View>
  );
}

const Aside = ({ children }: { children: string }) => (
  <Text size="footnote" tone="ink-2">
    {children}
  </Text>
);
