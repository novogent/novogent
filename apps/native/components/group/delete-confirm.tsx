import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Text } from "@novogent/ui-native/components/text";
import { useToast } from "@novogent/ui-native/components/toast";
import { useState } from "react";
import { View } from "react-native";

/** What a press cannot take back, said once more before it is done. */
export function Confirm({
  title,
  body,
  action,
  busy,
  onConfirm,
  onCancel,
  testID,
}: {
  title: string;
  body: string;
  /** The words of the button that does it. */
  action: string;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  testID: string;
}) {
  const { t } = useTranslation();
  return (
    <View accessibilityLiveRegion="polite" className="gap-4 rounded-xl bg-danger-soft p-4">
      <View className="gap-1">
        <Text size="subhead" strong accessibilityRole="header">
          {title}
        </Text>
        <Text size="subhead" tone="ink-2">
          {body}
        </Text>
      </View>
      <View className="flex-row flex-wrap justify-end gap-2">
        <Button onPress={onCancel} disabled={busy}>
          {t("groups.sheet.cancel")}
        </Button>
        <Button testID={testID} variant="danger" onPress={onConfirm} busy={busy}>
          {action}
        </Button>
      </View>
    </View>
  );
}

/** The one confirmation before a group is deleted, which cannot be undone. */
export function DeleteGroupConfirm({
  confirmId,
  onDelete,
  onCancel,
}: {
  confirmId: string;
  onDelete: () => Promise<void>;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [deleting, setDeleting] = useState(false);
  return (
    <Confirm
      testID={confirmId}
      title={t("groups.sheet.deleteTitle")}
      body={t("groups.sheet.deleteBody")}
      action={t("groups.sheet.deleteConfirm")}
      busy={deleting}
      onCancel={onCancel}
      onConfirm={() => {
        setDeleting(true);
        onDelete().catch(() => {
          setDeleting(false);
          toast({ text: t("groups.sheet.deleteFailed") });
        });
      }}
    />
  );
}
