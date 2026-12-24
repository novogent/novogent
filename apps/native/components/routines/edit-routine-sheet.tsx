import type { Routine } from "@novogent/api/schemas/routines";
import { useEditRoutine } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { View } from "react-native";

import { CheckField, FooterNote } from "./controls";
import { WhenFields } from "./when-fields";

/** Changes a routine's name, instructions, schedule or extra channels. */
export function EditRoutineSheet({
  routine,
  botName,
  open,
  onOpenChange,
}: {
  routine: Routine;
  botName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const form = useEditRoutine({ routine, botName, open, onSaved: () => onOpenChange(false) });
  const { draft, setDraft, problem } = form;
  return (
    <Sheet
      open={open}
      onClose={() => onOpenChange(false)}
      title={t("routines.detail.editTitle")}
      footer={
        <View>
          <FooterNote failure={form.failure} note={form.footnote} />
          <Button
            testID="save-routine"
            variant="primary"
            size="lg"
            disabled={Boolean(problem)}
            busy={form.pending}
            onPress={form.submit}
          >
            {form.pending ? t("routines.form.saving") : t("routines.form.save")}
          </Button>
        </View>
      }
    >
      <View className="gap-6 px-5">
        <Field
          testID="routine-name"
          label={t("routines.form.name")}
          value={form.name}
          onChangeText={form.setName}
          maxLength={80}
          autoComplete="off"
        />
        <Field
          testID="routine-what"
          label={t("routines.form.what", { name: botName })}
          value={draft.instruction}
          onChangeText={(instruction) => setDraft({ ...draft, instruction })}
          maxLength={8000}
          multiline
        />
        <WhenFields
          draft={draft}
          onChange={setDraft}
          routine={routine}
          kinds={form.kinds}
          keepText={form.keepText}
          botName={botName}
          channels={form.channels}
          review={form.review}
          past={problem === "past"}
        />
        {form.owner ? (
          <CheckField
            value={draft.check}
            onChange={(check) => setDraft({ ...draft, check })}
            botName={botName}
            changed={routine.check?.changed}
          />
        ) : null}
      </View>
    </Sheet>
  );
}
