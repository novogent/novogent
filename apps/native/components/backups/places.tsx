import type { BackupStatus } from "@novogent/api/schemas/backups";
import { useBackupFolder, useBackupStorage } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { Card } from "@novogent/ui-native/components/list";
import { Text } from "@novogent/ui-native/components/text";
import type { ComponentProps, ReactNode } from "react";
import { View } from "react-native";

/** A field for an address, a name or a key: nothing corrects, capitalizes or fills it in. */
export function TextInput({
  error,
  ...props
}: Omit<ComponentProps<typeof Field>, "error"> & { error?: string | null }) {
  return (
    <Field
      autoComplete="off"
      autoCapitalize="none"
      autoCorrect={false}
      spellCheck={false}
      textContentType="none"
      importantForAutofill="no"
      error={error ?? undefined}
      {...props}
    />
  );
}

/** One place's settings: its title, its fields and buttons on a card, and what it does. */
export function Place({
  title,
  footer,
  testID,
  children,
}: {
  title: string;
  footer?: string;
  testID: string;
  children: ReactNode;
}) {
  return (
    <View testID={testID} className="gap-1.5">
      <Text size="footnote" tone="ink-2" strong accessibilityRole="header" className="px-1">
        {title}
      </Text>
      <Card>
        <View className="gap-4 px-4 py-3">{children}</View>
      </Card>
      {footer ? (
        <Text size="footnote" tone="ink-2" className="px-1">
          {footer}
        </Text>
      ) : null}
    </View>
  );
}

const Buttons = ({ children }: { children: ReactNode }) => (
  <View className="flex-row flex-wrap gap-2">{children}</View>
);

/** The folder on the server's computer each backup is also copied into. */
export function FolderPlace({ status }: { status: BackupStatus }) {
  const { t } = useTranslation();
  const form = useBackupFolder(status);
  return (
    <Place
      testID="backup-folder"
      title={t("settings.backups.folder.title")}
      footer={t("settings.backups.folder.footer")}
    >
      <TextInput
        testID="backup-folder-path"
        label={t("settings.backups.folder.label")}
        hint={t("settings.backups.folder.hint")}
        error={form.problem}
        value={form.folder}
        maxLength={1024}
        onChangeText={form.setFolder}
        returnKeyType="done"
      />
      <Buttons>
        <Button testID="backup-folder-save" disabled={!form.canSave} onPress={form.save}>
          {t("settings.backups.folder.save")}
        </Button>
        {status.folder ? (
          <Button variant="quietDanger" disabled={form.busy} onPress={form.remove}>
            {t("settings.backups.folder.remove")}
          </Button>
        ) : null}
      </Buttons>
    </Place>
  );
}

/** S3-compatible storage each backup is also uploaded to; the server checks the keys first. */
export function S3Place({ status }: { status: BackupStatus }) {
  const { t } = useTranslation();
  const form = useBackupStorage(status);
  const { target, set } = form;
  return (
    <Place
      testID="backup-s3"
      title={t("settings.backups.s3.title")}
      footer={t("settings.backups.s3.footer")}
    >
      <TextInput
        label={t("settings.backups.s3.endpoint")}
        hint={t("settings.backups.s3.endpointHint")}
        inputMode="url"
        value={target.endpoint}
        maxLength={512}
        onChangeText={(value) => set("endpoint", value)}
      />
      <TextInput
        label={t("settings.backups.s3.bucket")}
        value={target.bucket}
        maxLength={63}
        onChangeText={(value) => set("bucket", value)}
      />
      <TextInput
        label={t("settings.backups.s3.region")}
        hint={t("settings.backups.s3.regionHint")}
        value={target.region}
        maxLength={64}
        onChangeText={(value) => set("region", value)}
      />
      <TextInput
        label={t("settings.backups.s3.prefix")}
        hint={t("settings.backups.s3.prefixHint")}
        value={target.prefix}
        maxLength={512}
        onChangeText={(value) => set("prefix", value)}
      />
      <TextInput
        label={t("settings.backups.s3.accessKeyId")}
        value={target.accessKeyId}
        maxLength={256}
        onChangeText={(value) => set("accessKeyId", value)}
      />
      <TextInput
        label={t("settings.backups.s3.secretAccessKey")}
        hint={form.kept ? t("settings.backups.s3.secretKept") : undefined}
        error={form.problem}
        secureTextEntry
        value={form.secret}
        maxLength={512}
        onChangeText={form.setSecret}
      />
      <Buttons>
        <Button testID="backup-s3-save" disabled={!form.canSave} onPress={form.save}>
          {t("settings.backups.s3.save")}
        </Button>
        {status.s3 ? (
          <Button variant="quietDanger" disabled={form.busy} onPress={form.remove}>
            {t("settings.backups.s3.remove")}
          </Button>
        ) : null}
      </Buttons>
    </Place>
  );
}
