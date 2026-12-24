import { writtenOut } from "@novogent/api/schemas/written-out";
import { useTranslation } from "@novogent/i18n";
import { Icon } from "@novogent/ui-native/components/icon";
import { Text } from "@novogent/ui-native/components/text";
import { ChevronDown, ChevronUp } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";

/** A file somebody else wrote; `content` is null for one nobody could read as text. */
export interface TextFile {
  path: string;
  content: string | null;
}

/** Text files a person opens one by one to read, each whole: the parts a Bot from elsewhere brings. */
export function TextFiles({ files }: { files: readonly TextFile[] }) {
  const { t } = useTranslation();
  return (
    <View>
      {files.map(({ path, content }) =>
        content === null ? (
          <View key={path} accessible className="min-h-11 justify-center">
            <Text size="footnote" tone="ink-2">
              {writtenOut(path)}
            </Text>
            <Text size="footnote" tone="ink-2">
              {t("botEditor.arrival.unreadable")}
            </Text>
          </View>
        ) : (
          <Opening key={path} path={path} content={content} />
        ),
      )}
    </View>
  );
}

/** Its text is drawn once it opens: a Bot may bring megabytes of it. */
function Opening({ path, content }: { path: string; content: string }) {
  const [open, setOpen] = useState(false);
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((now) => !now)}
        className="min-h-11 flex-row items-center gap-1 active:opacity-60"
      >
        <Text size="footnote" strong className="shrink">
          {writtenOut(path)}
        </Text>
        <Icon icon={open ? ChevronUp : ChevronDown} size={14} />
      </Pressable>
      {open ? (
        <ScrollView nestedScrollEnabled className="mb-2 max-h-64 rounded-lg bg-fill-2 px-3 py-2">
          <Text selectable size="caption">
            {writtenOut(content)}
          </Text>
        </ScrollView>
      ) : null}
    </View>
  );
}
