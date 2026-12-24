import { entryNameSchema, type FolderEntry } from "@novogent/api/schemas/files";
import { errorCode, nameOf, parentOf } from "@novogent/core";
import { useMoveFolders } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { Row, Tile } from "@novogent/ui-native/components/list";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { ListSkeleton, LoadError } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { CornerLeftUp, Folder } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

/** Asks for one name: a new folder's, or an entry's new one. `error` is the server's refusal. */
export function NameSheet({
  title,
  action,
  initial = "",
  error,
  pending,
  onOpenChange,
  onName,
}: {
  title: string;
  action: string;
  initial?: string;
  error: string | null;
  pending: boolean;
  onOpenChange: (open: boolean) => void;
  onName: (name: string) => void;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState(initial);
  // A rename opens with the name before its extension selected, the part one usually changes. Held
  // only until the person types or moves the cursor.
  const dot = initial.lastIndexOf(".");
  const [selection, setSelection] = useState<{ start: number; end: number } | undefined>(
    initial ? { start: 0, end: dot > 0 ? dot : initial.length } : undefined,
  );
  const valid = entryNameSchema.safeParse(name);
  const send = () => {
    if (valid.success && !pending) onName(valid.data);
  };
  return (
    <Sheet
      open
      onClose={() => onOpenChange(false)}
      title={title}
      footer={
        <Button
          testID="name-save"
          variant="primary"
          size="lg"
          disabled={!valid.success}
          busy={pending}
          onPress={send}
        >
          {action}
        </Button>
      }
    >
      <View className="px-5 pb-2">
        <Field
          testID="name"
          label={t("files.name")}
          hint={t("files.nameHint")}
          error={error ?? undefined}
          value={name}
          selection={selection}
          onSelectionChange={() => setSelection(undefined)}
          onChangeText={setName}
          onSubmitEditing={send}
          maxLength={255}
          autoFocus
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="done"
        />
      </View>
    </Sheet>
  );
}

/**
 * Picks the folder entries move to, starting where the first is; a folder never goes inside
 * itself.
 */
export function MoveSheet({
  entries,
  error,
  pending,
  onOpenChange,
  onMove,
}: {
  entries: readonly FolderEntry[];
  error: string | null;
  pending: boolean;
  onOpenChange: (open: boolean) => void;
  onMove: (parent: string) => void;
}) {
  const { t } = useTranslation();
  const { at, setAt, listing, folders, already } = useMoveFolders(entries);
  const [only] = entries;
  return (
    <Sheet
      open
      onClose={() => onOpenChange(false)}
      title={
        entries.length === 1 && only
          ? t("files.moveTitle", { name: only.name })
          : t("files.moveTitleMany", { count: entries.length })
      }
      footer={
        <Button
          testID="move-here"
          variant="primary"
          size="lg"
          disabled={already}
          busy={pending}
          onPress={() => onMove(at)}
        >
          {t("files.moveHere")}
        </Button>
      }
    >
      <Text
        size="footnote"
        tone="ink-2"
        strong
        accessibilityLiveRegion="polite"
        className="px-5 pb-1"
      >
        {at ? nameOf(at) : t("files.home")}
      </Text>
      {error ? (
        <Text
          testID="problem"
          size="footnote"
          tone="danger"
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          className="px-5 pb-1"
        >
          {error}
        </Text>
      ) : null}
      {listing.isPending ? (
        <ListSkeleton rows={3} />
      ) : listing.isError ? (
        <LoadError
          message={
            errorCode(listing.error) === "NOT_FOUND" ? t("files.missing") : t("files.loadError")
          }
          onRetry={() => void listing.refetch()}
        />
      ) : (
        <View className="px-1">
          {at ? (
            <Row
              testID="move-up"
              leading={<Tile icon={CornerLeftUp} />}
              title={t("files.moveUp")}
              onPress={() => setAt(parentOf(at))}
            />
          ) : null}
          {folders.map((entry) => (
            <Row
              key={entry.path}
              testID={`into-${entry.name}`}
              leading={<Tile icon={Folder} />}
              title={entry.name}
              opens
              onPress={() => setAt(entry.path)}
            />
          ))}
          {folders.length === 0 ? (
            <Text size="footnote" tone="ink-2" className="px-4 py-3">
              {t("files.noFolders")}
            </Text>
          ) : null}
        </View>
      )}
    </Sheet>
  );
}
