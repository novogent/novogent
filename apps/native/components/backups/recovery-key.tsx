import { useApi } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Card, ListGroup, Row } from "@novogent/ui-native/components/list";
import { Notice } from "@novogent/ui-native/components/states";
import { Switch } from "@novogent/ui-native/components/switch";
import { Text } from "@novogent/ui-native/components/text";
import { Check, Copy, Share, TriangleAlert } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { MONO } from "@/components/chat/markdown";
import { useCopy } from "@/components/chat/use-copy";
import { shareFile } from "@/components/settings/share-file";

/**
 * The recovery key, shown once: the owner copies or saves it and says so before backups use it.
 * `replacing` warns that the backups made so far still need the key they were made with.
 */
export function RecoveryKey({
  recoveryKey,
  replacing,
  busy,
  onConfirm,
}: {
  recoveryKey: string;
  replacing: boolean;
  busy: boolean;
  onConfirm: () => void;
}) {
  const { t } = useTranslation();
  const { tell } = useApi();
  const { copied, copy } = useCopy();
  const [saved, setSaved] = useState(false);

  const saveFile = async () => {
    const name = t("settings.backups.key.fileName");
    try {
      await shareFile(name, async (file) =>
        file.write(t("settings.backups.key.fileText", { key: recoveryKey })),
      );
    } catch {
      tell({ tone: "error", text: t("files.downloadFailed", { name }) });
    }
  };

  return (
    <View testID="backup-recovery-key" className="gap-4">
      <Card>
        <View className="gap-3 px-4 py-3">
          <Text strong accessibilityRole="header">
            {t("settings.backups.key.title")}
          </Text>
          <Text size="subhead" tone="ink-2">
            {t("settings.backups.key.body")}
          </Text>
          <View className="rounded-lg bg-fill-2 px-3 py-3">
            <Text size="footnote" selectable style={MONO}>
              {recoveryKey}
            </Text>
          </View>
          <View className="flex-row flex-wrap gap-2">
            <Button
              testID="copy-recovery-key"
              icon={copied ? Check : Copy}
              onPress={() => void copy(recoveryKey)}
            >
              {t(copied ? "settings.backups.key.copied" : "settings.backups.key.copy")}
            </Button>
            <Button testID="save-recovery-key" icon={Share} onPress={() => void saveFile()}>
              {t("settings.backups.key.save")}
            </Button>
          </View>
        </View>
      </Card>
      {replacing ? (
        <Notice tone="warning" icon={TriangleAlert}>
          {t("settings.backups.key.replacing")}
        </Notice>
      ) : null}
      <ListGroup>
        <Row
          title={t("settings.backups.key.saved")}
          trailing={
            <Switch
              testID="recovery-key-saved"
              checked={saved}
              onCheckedChange={setSaved}
              label={t("settings.backups.key.saved")}
            />
          }
        />
      </ListGroup>
      <Button
        testID="confirm-recovery-key"
        variant="primary"
        size="lg"
        busy={busy}
        disabled={!saved}
        onPress={onConfirm}
      >
        {t(replacing ? "settings.backups.key.useNew" : "settings.backups.key.turnOn")}
      </Button>
    </View>
  );
}
