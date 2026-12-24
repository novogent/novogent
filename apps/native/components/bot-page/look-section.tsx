import type { BotEdit } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Notice } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { TriangleAlert } from "lucide-react-native";
import { View } from "react-native";

import { EditorFields } from "@/components/bot-editor/editor-fields";

/** The editor's fields on the page itself, with their own face showing the look chosen. */
export function LookSection({
  edit,
  botId,
  takenNames,
}: {
  edit: BotEdit;
  botId: string;
  /** The other Bots' names, which this one cannot take. */
  takenNames: readonly string[];
}) {
  const { t } = useTranslation();
  return (
    <View testID="look" className="gap-3">
      <Text size="footnote" tone="ink-2" strong accessibilityRole="header" className="px-1">
        {t("botPage.look.title")}
      </Text>
      <EditorFields
        draft={edit.draft}
        original={edit.original}
        onChange={edit.change}
        onSubmit={() => void edit.save()}
        faceId={botId}
        takenNames={takenNames}
        busy={edit.saving}
      />
    </View>
  );
}

/** Whether there is anything to save or discard, so the page never asks to save nothing. */
export const hasEdit = (edit: BotEdit): boolean => edit.changed || edit.saving;

/** Save and Discard at the foot of the screen, for as long as {@link hasEdit} says so. */
export function SaveBar({ edit }: { edit: BotEdit }) {
  const { t } = useTranslation();
  return (
    <>
      {edit.failed ? (
        <Notice tone="danger" icon={TriangleAlert}>
          {edit.failed === "lost"
            ? t("botPage.notGiven.lost", { name: edit.original.name })
            : t("botEditor.saveFailed")}
        </Notice>
      ) : null}
      <View className="flex-row gap-2">
        <Button testID="look-discard" size="lg" onPress={edit.discard} disabled={edit.saving}>
          {t("botPage.look.discard")}
        </Button>
        <View className="flex-1">
          <Button
            testID="look-save"
            variant="primary"
            size="lg"
            disabled={!edit.ready}
            busy={edit.saving}
            onPress={() => void edit.save()}
          >
            {t("botPage.look.save")}
          </Button>
        </View>
      </View>
    </>
  );
}
