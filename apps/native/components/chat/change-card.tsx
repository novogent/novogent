import type { FileChanges } from "@novogent/api/schemas/chat";
import { changedFileName } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Icon } from "@novogent/ui-native/components/icon";
import { Text } from "@novogent/ui-native/components/text";
import { FileDiff } from "lucide-react-native";
import { memo } from "react";
import { View } from "react-native";

import { ChangeRestore } from "./restore";

/** Line counts read aloud as words, shown as `+12 −3`. */
function Lines({ added, removed }: { added: number; removed: number }) {
  const { t } = useTranslation();
  return (
    <Text
      size="footnote"
      tone="ink-2"
      accessibilityLabel={t("chat.changes.linesSpoken", { added, removed })}
    >
      {t("chat.changes.lines", { added, removed })}
    </Text>
  );
}

/**
 * The files a turn's edits changed, each with the lines it added and removed; once the reply
 * `replyId` ended, the way to read and restore them.
 */
export const ChangeCard = memo(function ChangeCard({
  changes,
  replyId,
}: {
  changes: FileChanges;
  /** The finished reply's entry id; absent while it is being written. */
  replyId?: string;
}) {
  const { t } = useTranslation();
  const added = changes.files.reduce((sum, file) => sum + file.added, 0);
  const removed = changes.files.reduce((sum, file) => sum + file.removed, 0);
  return (
    <View testID="change-card" className="gap-2 rounded-3xl bg-elevated p-4 shadow-card">
      <View className="flex-row flex-wrap items-baseline justify-between gap-x-3">
        <Text size="subhead" strong accessibilityRole="header" className="shrink">
          {t("chat.changes.title", { count: changes.files.length })}
        </Text>
        <Lines added={added} removed={removed} />
      </View>
      {changes.files.map((file) => {
        const { name, folder } = changedFileName(file.path);
        return (
          <View key={file.path} accessible className="flex-row items-start gap-2.5">
            <View className="pt-0.5">
              <Icon icon={FileDiff} size={16} tone="ink-2" />
            </View>
            <View className="flex-1">
              <Text size="subhead">{name}</Text>
              {folder ? (
                <Text size="footnote" tone="ink-2">
                  {folder}
                </Text>
              ) : null}
            </View>
            <Lines added={file.added} removed={file.removed} />
          </View>
        );
      })}
      {changes.more ? (
        <Text size="footnote" tone="ink-2">
          {t("chat.changes.more")}
        </Text>
      ) : null}
      {replyId ? <ChangeRestore replyId={replyId} /> : null}
    </View>
  );
});
