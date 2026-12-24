import type { FolderEntry } from "@novogent/api/schemas/files";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { Text } from "@novogent/ui-native/components/text";
import { CheckCheck, FolderInput, Share, Trash2, X } from "lucide-react-native";
import { ActivityIndicator, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useDownload } from "./shared";

/** The room the bar takes at the bottom of a page, which the page keeps free under its content. */
export const SELECTION_ROOM = 120;

/**
 * What can be done to the picked entries at once (move, share the files, delete with one undo), over
 * the foot of the page where a thumb reaches it.
 */
export function SelectionBar({
  entries,
  picked,
  onPick,
  onMove,
  onDelete,
  deleting,
}: {
  /** The entries the list shows, which "all" picks. */
  entries: readonly FolderEntry[];
  picked: readonly FolderEntry[];
  onPick: (paths: readonly string[]) => void;
  onMove: () => void;
  onDelete: () => void;
  deleting: boolean;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const download = useDownload();
  const files = picked.filter((entry) => !entry.folder).map((entry) => entry.path);
  return (
    <View
      testID="selection-bar"
      accessibilityRole="toolbar"
      accessibilityLabel={t("files.select.label")}
      style={{ bottom: insets.bottom + 12 }}
      className="absolute inset-x-4 max-w-xl gap-1 self-center rounded-3xl bg-elevated py-2 ps-2 pe-2 shadow-float"
    >
      <View className="flex-row items-center">
        <IconButton
          testID="pick-none"
          icon={X}
          label={t("files.select.clear")}
          onPress={() => onPick([])}
        />
        <Text size="subhead" strong accessibilityLiveRegion="polite" className="flex-1 px-1">
          {t("files.select.count", { count: picked.length })}
        </Text>
        {picked.length < entries.length ? (
          <Button
            size="sm"
            variant="quiet"
            icon={CheckCheck}
            testID="pick-all"
            onPress={() => onPick(entries.map((entry) => entry.path))}
          >
            {t("files.select.all")}
          </Button>
        ) : null}
      </View>
      <View className="flex-row flex-wrap items-center gap-2">
        <Button testID="move-picked" icon={FolderInput} onPress={onMove}>
          {t("files.move")}
        </Button>
        {files.length ? (
          download.isPending ? (
            <View className="size-control-md items-center justify-center">
              <ActivityIndicator accessibilityLabel={t("common.loading")} />
            </View>
          ) : (
            <IconButton
              testID="share-picked"
              variant="filled"
              icon={Share}
              label={t("phone.files.share")}
              onPress={() => download.mutate(...files)}
            />
          )
        ) : null}
        <Button
          testID="delete-picked"
          variant="quietDanger"
          icon={Trash2}
          busy={deleting}
          onPress={onDelete}
        >
          {t("files.delete")}
        </Button>
      </View>
    </View>
  );
}
