import type { MemoryEntry, MemoryOverview } from "@novogent/api/schemas/memory";
import { useMemoryEntryEdit } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { Check } from "lucide-react-native";
import { View } from "react-native";

import { NoteCard, NoteEditor } from "./note-card";

interface MemoryEntryCardProps {
  botId: string;
  name: string;
  entry: MemoryEntry;
  overview: MemoryOverview;
  editing: boolean;
  /** This entry's text just landed from an edit: it shows a quiet tick. */
  landed: boolean;
  onEdit: () => void;
  /** Leaves the editor with the saved text, or null when nothing was saved. */
  onDone: (saved: string | null) => void;
  onForget: () => void;
  /** Throws the edit away and shows the list as Hermes has it now. */
  onShowLatest: () => void;
}

/** One thing the Bot remembers: read it, change it in place, or forget it. */
export function MemoryEntryCard(props: MemoryEntryCardProps) {
  const { t } = useTranslation();
  const { entry, editing, landed, onEdit, onForget } = props;
  if (editing) return <Editor {...props} />;
  return (
    <NoteCard
      testID="memory-entry"
      text={entry.text}
      mark={
        landed ? (
          <View
            accessible
            accessibilityLiveRegion="polite"
            accessibilityLabel={t("memory.saved")}
            className="size-control-md items-center justify-center"
          >
            <Icon icon={Check} tone="success" />
          </View>
        ) : undefined
      }
      onEdit={onEdit}
      onForget={onForget}
    />
  );
}

function Editor({ botId, name, entry, overview, onDone, onShowLatest }: MemoryEntryCardProps) {
  const { t } = useTranslation();
  const { text, setText, saving, changed, ready, notice, save } = useMemoryEntryEdit({
    botId,
    name,
    entry,
    overview,
    onDone,
  });
  return (
    <NoteEditor
      id="memory-edit"
      text={text}
      onChange={setText}
      saving={saving}
      ready={ready}
      notice={notice}
      extra={changed ? <Button onPress={onShowLatest}>{t("memory.showLatest")}</Button> : undefined}
      onSave={save}
      onCancel={() => onDone(null)}
    />
  );
}
