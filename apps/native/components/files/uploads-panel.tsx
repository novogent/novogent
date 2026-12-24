import type { UploadItem } from "@novogent/core";
import { useUploadWords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { ListGroup } from "@novogent/ui-native/components/list";
import { Text } from "@novogent/ui-native/components/text";
import { RotateCw, X } from "lucide-react-native";
import { View } from "react-native";

import { useUploads } from "@/lib/upload";

const isOver = ({ state }: UploadItem) =>
  state === "done" || state === "failed" || state === "cancelled";

function UploadRow({
  item,
  onRetry,
  onCancel,
}: {
  item: UploadItem;
  onRetry: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const words = useUploadWords();
  const share = item.size === 0 ? 1 : item.sent / item.size;
  const over = isOver(item);
  return (
    <View testID={`upload-${item.name}`} className="py-2.5 ps-4 pe-1.5">
      <View className="flex-row items-center gap-3">
        <View className="flex-1">
          <Text size="subhead" numberOfLines={2} ellipsizeMode="middle">
            {item.name}
          </Text>
          <Text
            size="footnote"
            tone={item.state === "failed" ? "danger" : "ink-2"}
            accessibilityLiveRegion={over || item.state === "waiting" ? "polite" : "none"}
          >
            {words(item)}
          </Text>
        </View>
        {item.state === "failed" || item.state === "cancelled" ? (
          <IconButton
            testID="upload-retry"
            icon={RotateCw}
            label={t("files.uploads.retry", { name: item.name })}
            onPress={onRetry}
          />
        ) : over ? null : (
          <IconButton
            testID="upload-cancel"
            icon={X}
            label={t("files.uploads.cancel", { name: item.name })}
            onPress={onCancel}
          />
        )}
      </View>
      {over ? null : (
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={item.name}
          accessibilityValue={{ min: 0, max: 100, now: Math.round(share * 100) }}
          className="me-2.5 mt-2 h-1 overflow-hidden rounded-full bg-fill-2"
        >
          <View
            style={{ width: `${Math.max(2, share * 100)}%` }}
            className={`h-full rounded-full ${item.state === "waiting" ? "bg-warning" : "bg-accent"}`}
          />
        </View>
      )}
    </View>
  );
}

/** The files on their way into the working folder, and those that arrived or did not. */
export function UploadsPanel() {
  const { t } = useTranslation();
  const { items, uploads } = useUploads();
  if (items.length === 0) return null;
  return (
    <View testID="uploads" className="gap-1.5">
      <View className="min-h-8 flex-row flex-wrap items-center justify-between gap-3 ps-1">
        <Text size="footnote" tone="ink-2" strong accessibilityRole="header">
          {t("files.uploads.title")}
        </Text>
        {items.some(isOver) ? (
          <Button size="sm" variant="quiet" onPress={() => uploads.clear()}>
            {t("files.uploads.clear")}
          </Button>
        ) : null}
      </View>
      <ListGroup>
        {items.map((item) => (
          <UploadRow
            key={item.key}
            item={item}
            onRetry={() => uploads.retry(item.key)}
            onCancel={() => uploads.cancel(item.key)}
          />
        ))}
      </ListGroup>
    </View>
  );
}
