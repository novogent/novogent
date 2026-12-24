import { fileSize } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Icon } from "@novogent/ui-native/components/icon";
import { Text } from "@novogent/ui-native/components/text";
import { FileText } from "lucide-react-native";
import { View } from "react-native";

/** What the card looks like, for a button that is one. */
export const FILE_CARD =
  "min-h-16 w-52 max-w-full flex-row items-center gap-2 rounded-xl bg-fill-1 px-3 py-2";

/** A file that is no picture: its icon, name and size. */
export function FileCardContent({ name, size }: { name: string; size: number }) {
  const { i18n } = useTranslation();
  return (
    <>
      <Icon icon={FileText} size={20} />
      <View className="shrink">
        <Text size="footnote" strong numberOfLines={1} ellipsizeMode="middle">
          {name}
        </Text>
        <Text size="caption" tone="ink-2">
          {fileSize(size, i18n.language)}
        </Text>
      </View>
    </>
  );
}

export function FileCard({ file }: { file: { name: string; size: number } }) {
  return (
    <View accessible className={FILE_CARD}>
      <FileCardContent name={file.name} size={file.size} />
    </View>
  );
}
