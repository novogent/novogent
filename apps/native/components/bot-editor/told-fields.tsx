import {
  ANSWER_LENGTHS,
  ANSWER_RULES_MAX,
  ANSWER_TONES,
  type AnswerStyle,
  BOT_SOUL_MAX,
} from "@novogent/api/schemas/bots";
import { answerRulesTooLong, type BotDraft, instructionsIssue } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Field } from "@novogent/ui-native/components/field";
import { Segmented } from "@novogent/ui-native/components/segmented";
import { Text } from "@novogent/ui-native/components/text";
import type { ReactNode } from "react";
import { View } from "react-native";

import { RadioGrid } from "@/components/radio-grid";

/** The choice that sets nothing: the tone its instructions give, or as long as the question needs. */
const OPEN = "open";
const TONES = [OPEN, ...ANSWER_TONES] as const;
const LENGTHS = [OPEN, ...ANSWER_LENGTHS] as const;

/** The Bot's instructions, whole and always open, whichever way of answering is chosen. */
export function InstructionsField({
  draft,
  original,
  disabled = false,
  onSoul,
}: {
  draft: BotDraft;
  /** The Bot as it is saved; left out for a new one. */
  original?: BotDraft | undefined;
  disabled?: boolean;
  onSoul: (soul: string) => void;
}) {
  const { t } = useTranslation();
  const issue = instructionsIssue(draft, original);
  return (
    <Field
      testID="bot-instructions"
      label={t("botEditor.instructions")}
      hint={t("botEditor.instructionsHint")}
      error={
        issue === "long"
          ? t("botEditor.instructionsLong", { used: draft.soul.trim().length, max: BOT_SOUL_MAX })
          : // A new Bot has none until it has a name, which is asked for above.
            issue === "empty" && draft.name.trim()
            ? t("botEditor.instructionsEmpty")
            : undefined
      }
      multiline
      editable={!disabled}
      value={draft.soul}
      onChangeText={onSoul}
      placeholder={t("botEditor.instructionsPlaceholder")}
    />
  );
}

/** How the Bot answers: a tone with a sample of it, a length and the person's own rules. */
export function AnswerStyleFields({
  draft,
  face,
  disabled = false,
  onStyle,
}: {
  draft: BotDraft;
  /** The Bot's face beside the sample. */
  face: ReactNode;
  disabled?: boolean;
  onStyle: (style: AnswerStyle) => void;
}) {
  const { t } = useTranslation();
  const style = draft.answerStyle;
  const set = (patch: Partial<AnswerStyle>) => onStyle({ ...style, ...patch });
  return (
    <>
      <View className="gap-2" pointerEvents={disabled ? "none" : "auto"}>
        <Text size="subhead" strong>
          {t("botEditor.tone")}
        </Text>
        <RadioGrid
          legend={t("botEditor.tone")}
          options={TONES}
          value={style.tone ?? OPEN}
          onChange={(tone) => set({ tone: tone === OPEN ? null : tone })}
          label={(tone) => t(`botEditor.tones.${tone}`)}
          render={(tone, selected) => (
            <View
              className={`min-h-control-md items-center justify-center rounded-full px-4 py-1 ${
                selected ? "bg-accent" : "bg-elevated"
              }`}
            >
              <Text size="subhead" strong tone={selected ? "accent-ink" : "ink-2"}>
                {t(`botEditor.tones.${tone}`)}
              </Text>
            </View>
          )}
        />
        {style.tone ? (
          <View className="mt-1 flex-row items-end gap-2">
            {face}
            <View className="shrink rounded-xl rounded-es-md bg-elevated px-3.5 py-2">
              <Text size="subhead">{t(`botEditor.samples.${style.tone}`)}</Text>
            </View>
          </View>
        ) : (
          <Text size="footnote" tone="ink-2">
            {t("botEditor.toneOpen")}
          </Text>
        )}
      </View>

      <View className="gap-2" pointerEvents={disabled ? "none" : "auto"}>
        <Text size="subhead" strong>
          {t("botEditor.length")}
        </Text>
        <Segmented
          legend={t("botEditor.length")}
          surface="ground"
          value={style.length ?? OPEN}
          options={LENGTHS.map((value) => ({ value, label: t(`botEditor.lengths.${value}`) }))}
          onChange={(length) => set({ length: length === OPEN ? null : length })}
        />
      </View>

      <Field
        testID="bot-rules-field"
        label={t("botEditor.rules")}
        hint={t("botEditor.rulesHint")}
        error={
          answerRulesTooLong(draft)
            ? t("botEditor.rulesLong", { used: style.rules.trim().length, max: ANSWER_RULES_MAX })
            : undefined
        }
        multiline
        editable={!disabled}
        value={style.rules}
        onChangeText={(rules) => set({ rules })}
        placeholder={t("botEditor.rulesPlaceholder")}
      />
    </>
  );
}
