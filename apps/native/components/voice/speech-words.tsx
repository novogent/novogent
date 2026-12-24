import { useSpeechWordRows, useSpeechWords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { Card, Row } from "@novogent/ui-native/components/list";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { ListSkeleton } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { Plus, X } from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { View } from "react-native";

type SpeechWords = ReturnType<typeof useSpeechWords>;

/** The names and terms the person taught speech-to-text: a row of their account that opens the list. */
export function SpeechWordsRow() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { words, failed, save, detail } = useSpeechWords();
  const close = () => setOpen(false);
  return (
    <>
      <Row
        testID="speech-words"
        title={t("voice.words.title")}
        detail={detail}
        opens
        onPress={() => setOpen(true)}
      />
      {words ? (
        // Read again each time it opens, so a list left unsaved is gone.
        <WordsForm key={String(open)} open={open} onClose={close} words={words} save={save} />
      ) : (
        <WordsSheet open={open} onClose={close}>
          {failed ? (
            <Text size="footnote" tone="danger" accessibilityRole="alert">
              {t("voice.words.loadFailed")}
            </Text>
          ) : (
            <ListSkeleton rows={3} />
          )}
        </WordsSheet>
      )}
    </>
  );
}

function WordsSheet({
  open,
  onClose,
  footer,
  children,
}: {
  open: boolean;
  onClose: () => void;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <Sheet open={open} onClose={onClose} title={t("voice.words.title")} footer={footer}>
      <View className="gap-3 px-5">
        <Text size="footnote" tone="ink-2">
          {t("voice.words.note")}
        </Text>
        {children}
      </View>
    </Sheet>
  );
}

function WordsForm({
  open,
  onClose,
  words,
  save,
}: {
  open: boolean;
  onClose: () => void;
  words: NonNullable<SpeechWords["words"]>;
  save: SpeechWords["save"];
}) {
  const { t } = useTranslation();
  const { rows, added, full, change, add, remove, kept } = useSpeechWordRows(words);
  return (
    <WordsSheet
      open={open}
      onClose={onClose}
      footer={
        <View className="gap-2.5">
          {save.isError ? (
            <Text
              size="footnote"
              tone="danger"
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              className="text-center"
            >
              {t("voice.words.saveFailed")}
            </Text>
          ) : null}
          <Button
            testID="save-speech-words"
            variant="primary"
            size="lg"
            busy={save.isPending}
            onPress={() => save.mutate({ words: kept() }, { onSuccess: onClose })}
          >
            {t("voice.words.save")}
          </Button>
        </View>
      }
    >
      {rows.map((each) => {
        const word = each.word.trim();
        return (
          <Card key={each.key} className="gap-3 bg-fill-1 px-4 py-3 shadow-none">
            <View className="flex-row items-end gap-2">
              <View className="flex-1">
                <Field
                  testID="speech-word"
                  label={t("voice.words.word")}
                  value={each.word}
                  maxLength={60}
                  autoFocus={each.key === added}
                  autoComplete="off"
                  autoCorrect={false}
                  spellCheck={false}
                  onChangeText={(next) => change(each.key, { word: next })}
                />
              </View>
              <IconButton
                icon={X}
                label={word ? t("voice.words.remove", { word }) : t("voice.words.removeEmpty")}
                onPress={() => remove(each.key)}
              />
            </View>
            <Field
              label={t("voice.words.heardAs")}
              value={each.heardAs}
              maxLength={60}
              autoComplete="off"
              autoCorrect={false}
              spellCheck={false}
              onChangeText={(next) => change(each.key, { heardAs: next })}
            />
          </Card>
        );
      })}
      <Button testID="add-speech-word" icon={Plus} disabled={full} onPress={add}>
        {t("voice.words.add")}
      </Button>
    </WordsSheet>
  );
}
