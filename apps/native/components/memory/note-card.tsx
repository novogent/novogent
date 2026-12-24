import { MOST_GROWTH } from "@novogent/ui-native/large-text";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { Card } from "@novogent/ui-native/components/list";
import { Text } from "@novogent/ui-native/components/text";
import { X } from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, TextInput, View } from "react-native";
import { useCSSVariable } from "uniwind";

/** One thing a memory holds, on its own card: a press edits it and the cross forgets it. */
export function NoteCard({
  testID,
  text,
  about,
  busy = false,
  mark,
  onEdit,
  onForget,
}: {
  testID: string;
  text: string;
  /** Whom it is about, above it. */
  about?: string;
  busy?: boolean;
  /** Stands in the place of the cross for a moment, as a tick does after an edit. */
  mark?: ReactNode;
  onEdit: () => void;
  onForget: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Card className={busy ? "opacity-50" : ""}>
      <View className="flex-row items-start pe-1">
        <Pressable
          testID={testID}
          accessibilityRole="button"
          accessibilityLabel={[about, text].filter(Boolean).join(", ")}
          accessibilityHint={t("memory.editLabel")}
          disabled={busy}
          onPress={onEdit}
          className="min-h-12 flex-1 justify-center gap-0.5 py-2.5 ps-4 pe-2 active:opacity-60"
        >
          {about ? (
            <Text size="footnote" tone="ink-2">
              {about}
            </Text>
          ) : null}
          <Text>{text}</Text>
        </Pressable>
        {mark ?? (
          <IconButton
            testID={`${testID}-forget`}
            icon={X}
            label={`${t("memory.forget")}: ${text}`}
            disabled={busy}
            onPress={onForget}
          />
        )}
      </View>
    </Card>
  );
}

/** A note as it is edited in its card's place, with Cancel and Save under it. */
export function NoteEditor({
  id,
  text,
  onChange,
  maxLength,
  saving,
  ready,
  notice,
  extra,
  onSave,
  onCancel,
}: {
  id: string;
  text: string;
  onChange: (text: string) => void;
  maxLength?: number;
  saving: boolean;
  ready: boolean;
  /** Why it was not saved, or what else to know. */
  notice: string | null;
  /** A button before Cancel. */
  extra?: ReactNode;
  onSave: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const [quiet, selection] = useCSSVariable(["--color-ink-3", "--color-focus-ring"]);
  return (
    <View className="gap-3 rounded-3xl border-2 border-focus-ring bg-elevated p-4 shadow-card">
      <TextInput
        maxFontSizeMultiplier={MOST_GROWTH}
        testID={id}
        autoFocus
        multiline
        scrollEnabled={false}
        textAlignVertical="top"
        accessibilityLabel={t("memory.editLabel")}
        accessibilityHint={notice ?? undefined}
        placeholderTextColor={String(quiet)}
        selectionColor={String(selection)}
        value={text}
        maxLength={maxLength}
        editable={!saving}
        onChangeText={onChange}
        className={`p-0 font-regular text-body text-ink ${saving ? "opacity-60" : ""}`}
      />
      {notice ? (
        <Text size="footnote" accessibilityRole="alert" accessibilityLiveRegion="polite">
          {notice}
        </Text>
      ) : null}
      <View className="flex-row flex-wrap items-center justify-end gap-2">
        {extra}
        <Button testID={`${id}-cancel`} variant="quiet" disabled={saving} onPress={onCancel}>
          {t("memory.cancel")}
        </Button>
        <Button
          testID={`${id}-save`}
          variant="primary"
          disabled={!ready}
          busy={saving}
          onPress={onSave}
        >
          {saving ? t("memory.saving") : t("memory.save")}
        </Button>
      </View>
    </View>
  );
}

/** The one-line field that tells a memory something, with its send button. */
export function TellField({
  id,
  label,
  value,
  onChange,
  onSend,
  ready,
  sendLabel,
  returnKey,
  icon,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  ready: boolean;
  sendLabel: string;
  returnKey: "done" | "send";
  icon: Parameters<typeof IconButton>[0]["icon"];
}) {
  const [quiet, selection] = useCSSVariable(["--color-ink-3", "--color-focus-ring"]);
  return (
    <View className="flex-row items-center gap-2 rounded-3xl bg-elevated py-1 ps-4 pe-1 shadow-card">
      <TextInput
        maxFontSizeMultiplier={MOST_GROWTH}
        testID={id}
        multiline
        submitBehavior="submit"
        accessibilityLabel={label}
        placeholder={label}
        placeholderTextColor={String(quiet)}
        selectionColor={String(selection)}
        value={value}
        maxLength={2000}
        onChangeText={onChange}
        onSubmitEditing={onSend}
        returnKeyType={returnKey}
        className="min-h-control-md flex-1 py-2.5 font-regular text-body text-ink"
      />
      <IconButton
        testID={`${id}-send`}
        icon={icon}
        label={sendLabel}
        variant="primary"
        disabled={!ready}
        onPress={onSend}
      />
    </View>
  );
}
