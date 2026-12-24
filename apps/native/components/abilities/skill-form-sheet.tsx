import { SKILL_BODY_MAX, SKILL_NEW_NAME_MAX } from "@novogent/api/schemas/abilities";
import { readableName } from "@novogent/core";
import { type SavedSkill, useSkillForm } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Text } from "@novogent/ui-native/components/text";
import { View } from "react-native";

/**
 * Writes a new piece of know-how, or changes the saved one. What was typed stays when the sheet
 * closes, until it is saved or discarded.
 */
export function SkillFormSheet({
  botId,
  name,
  saved,
  taken = [],
  open,
  onOpenChange,
}: {
  botId: string;
  name: string;
  /** The know-how to change; left out for a new one. */
  saved?: SavedSkill;
  /** The names this Bot has already. */
  taken?: readonly string[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const form = useSkillForm({
    botId,
    name,
    saved,
    taken,
    open,
    onSaved: () => onOpenChange(false),
  });
  const { draft, set, skill, failure } = form;

  return (
    <Sheet
      open={open}
      onClose={() => onOpenChange(false)}
      title={
        saved
          ? t("abilities.form.edit", { title: readableName(saved.name) })
          : t("abilities.form.new")
      }
      footer={
        <View className="gap-2.5">
          {failure ? (
            <Text size="footnote" tone="danger" accessibilityRole="alert" className="text-center">
              {failure}
            </Text>
          ) : null}
          <View className="flex-row gap-2">
            {form.discardable ? (
              <View className="flex-1">
                <Button testID="skill-discard" size="lg" onPress={form.discard}>
                  {t("abilities.form.discard")}
                </Button>
              </View>
            ) : null}
            <View className="flex-1">
              <Button
                testID="skill-save"
                variant="primary"
                size="lg"
                busy={form.saving}
                disabled={!form.ready}
                onPress={form.save}
              >
                {saved ? t("abilities.form.save") : t("abilities.form.add")}
              </Button>
            </View>
          </View>
        </View>
      }
    >
      <View className="gap-5 px-5 pt-1">
        <Text size="subhead" tone="ink-2">
          {form.forCompany ? t("abilities.form.forAll") : t("abilities.form.forOne", { name })}
        </Text>
        {saved ? null : (
          <Field
            testID="skill-name"
            label={t("abilities.form.name")}
            hint={
              skill ? t("abilities.form.savedAs", { value: skill }) : t("abilities.form.nameHint")
            }
            error={form.taken ?? undefined}
            value={draft.title}
            maxLength={SKILL_NEW_NAME_MAX}
            autoComplete="off"
            placeholder={t("abilities.form.namePlaceholder")}
            onChangeText={(title) => set({ title })}
          />
        )}
        <Field
          testID="skill-when"
          label={t("abilities.form.when")}
          hint={`${t("abilities.form.whenHint", { name })} ${form.length}`}
          error={form.tooLong ?? undefined}
          value={draft.description}
          multiline
          placeholder={t("abilities.form.whenPlaceholder")}
          onChangeText={(text) => set({ description: text.replace(/\s*\n\s*/g, " ") })}
        />
        <Field
          testID="skill-how"
          label={t("abilities.form.how")}
          hint={t("abilities.form.howHint")}
          value={draft.body}
          maxLength={SKILL_BODY_MAX}
          multiline
          placeholder={t("abilities.form.howPlaceholder")}
          onChangeText={(body) => set({ body })}
        />
      </View>
    </Sheet>
  );
}
