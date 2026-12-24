import type { LocalModel } from "@novogent/api/schemas/local-models";
import { useModelUsers } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Text } from "@novogent/ui-native/components/text";
import { View } from "react-native";

import { useShell } from "@/components/shell/shell-context";

import { useFormat } from "./format";
import { useModelHome } from "./model-home";

/** The one question before a downloaded model is deleted; it names the Bots set to it. */
export function LocalModelRemove({
  model,
  open,
  busy,
  onClose,
  onRemove,
}: {
  model: LocalModel;
  open: boolean;
  busy: boolean;
  onClose: () => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const format = useFormat();
  const { home } = useModelHome();
  const { roster } = useShell();
  const users = useModelUsers(
    model,
    home,
    roster.rows.map(({ bot }) => bot),
  );
  return (
    <Sheet
      open={open}
      onClose={() => {
        if (!busy) onClose();
      }}
      title={t("localModels.removeTitle", { name: model.name })}
      footer={
        <View className="gap-2">
          <Button
            testID="confirm-remove-model"
            size="lg"
            variant="danger"
            busy={busy}
            onPress={onRemove}
          >
            {t("localModels.removeConfirm")}
          </Button>
          <Button size="lg" disabled={busy} onPress={onClose}>
            {t("localModels.cancel")}
          </Button>
        </View>
      }
    >
      <View className="gap-3 px-5 pb-2">
        {users ? <Text size="subhead">{t("localModels.removeUsed", { bots: users })}</Text> : null}
        <Text size="subhead" tone="ink-2">
          {t("localModels.removeBody", { size: format.bytes(model.sizeBytes) })}
        </Text>
      </View>
    </Sheet>
  );
}
