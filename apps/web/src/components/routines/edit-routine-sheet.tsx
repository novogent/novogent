import type { Routine } from "@novogent/api/schemas/routines";
import { looksAtApp } from "@novogent/core";
import { useEditRoutine } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Input, Textarea } from "@novogent/ui/components/field";
import { useId } from "react";

import { Sheet } from "@/components/bot-page/sheet";

import { CheckField, Field } from "./controls";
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
  const formId = useId();
  const nameId = useId();
  const whatId = useId();
  const form = useEditRoutine({ routine, botName, open, onSaved: () => onOpenChange(false) });
  const { draft, setDraft, problem, failure } = form;

  const footer = (
    <div>
      {failure ? (
        <p role="alert" className="mb-2.5 text-center text-footnote text-danger">
          {failure}
        </p>
      ) : form.footnote ? (
        <p className="mb-2.5 text-center text-footnote text-ink-2" aria-live="polite">
          {form.footnote}
        </p>
      ) : null}
      <Button
        type="submit"
        form={formId}
        variant="primary"
        size="lg"
        disabled={Boolean(problem)}
        busy={form.pending}
      >
        {form.pending ? t("routines.form.saving") : t("routines.form.save")}
      </Button>
    </div>
  );

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("routines.detail.editTitle")}
      footer={footer}
    >
      <form
        id={formId}
        className="space-y-6"
        onSubmit={(event) => {
          event.preventDefault();
          form.submit();
        }}
      >
        <Field label={t("routines.form.name")} labelFor={nameId}>
          <Input
            id={nameId}
            value={form.name}
            maxLength={80}
            required
            autoComplete="off"
            onChange={(event) => form.setName(event.target.value)}
          />
        </Field>
        <Field label={t("routines.form.what", { name: botName })} labelFor={whatId}>
          <Textarea
            id={whatId}
            value={draft.instruction}
            maxLength={8000}
            rows={4}
            required
            onChange={(event) => setDraft({ ...draft, instruction: event.target.value })}
          />
        </Field>
        <WhenFields
          draft={draft}
          onChange={setDraft}
          routine={routine}
          kinds={form.kinds}
          keepText={form.keepText}
          botId={routine.botId}
          botName={botName}
          owner={form.owner}
          channels={form.channels}
          groups={form.groups}
          review={form.review}
          past={problem === "past"}
        />
        {form.owner && !looksAtApp(draft) ? (
          <CheckField
            value={draft.check}
            onChange={(check) => setDraft({ ...draft, check })}
            botName={botName}
            changed={routine.check?.changed}
          />
        ) : null}
      </form>
    </Sheet>
  );
}
