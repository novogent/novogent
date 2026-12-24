import { SKILL_BODY_MAX, SKILL_NEW_NAME_MAX } from "@novogent/api/schemas/abilities";
import { readableName } from "@novogent/core";
import { type SavedSkill, useSkillForm } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Input, Textarea } from "@novogent/ui/components/field";
import { useId } from "react";

import { Sheet } from "@/components/bot-page/sheet";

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
  const formId = useId();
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
      onOpenChange={onOpenChange}
      width="wide"
      title={
        saved
          ? t("abilities.form.edit", { title: readableName(saved.name) })
          : t("abilities.form.new")
      }
      description={
        form.forCompany ? t("abilities.form.forAll") : t("abilities.form.forOne", { name })
      }
      footer={
        <>
          {failure ? (
            <p role="alert" className="mb-2.5 text-center text-footnote text-pretty text-danger">
              {failure}
            </p>
          ) : null}
          <div className="flex gap-2">
            {form.discardable ? (
              <Button size="lg" onClick={form.discard} data-discard-skill className="flex-1">
                {t("abilities.form.discard")}
              </Button>
            ) : null}
            <Button
              variant="primary"
              size="lg"
              type="submit"
              form={formId}
              name="save-skill"
              busy={form.saving}
              disabled={!form.ready}
              className="flex-1"
            >
              {saved ? t("abilities.form.save") : t("abilities.form.add")}
            </Button>
          </div>
        </>
      }
    >
      <form
        id={formId}
        onSubmit={(event) => {
          event.preventDefault();
          form.save();
        }}
        className="space-y-5"
        noValidate
      >
        {saved ? null : (
          <Field
            label={t("abilities.form.name")}
            hint={
              skill ? t("abilities.form.savedAs", { value: skill }) : t("abilities.form.nameHint")
            }
            error={form.taken}
          >
            {({ id, describedBy, invalid }) => (
              <Input
                id={id}
                name="skill-name"
                value={draft.title}
                maxLength={SKILL_NEW_NAME_MAX}
                autoComplete="off"
                placeholder={t("abilities.form.namePlaceholder")}
                aria-describedby={describedBy}
                aria-invalid={invalid || undefined}
                onChange={(event) => set({ title: event.target.value })}
              />
            )}
          </Field>
        )}
        <Field
          label={t("abilities.form.when")}
          hint={t("abilities.form.whenHint", { name })}
          error={form.tooLong}
          aside={
            <span aria-hidden className="text-footnote text-ink-2 tabular-nums">
              {form.length}
            </span>
          }
        >
          {({ id, describedBy, invalid }) => (
            <Textarea
              id={id}
              name="skill-when"
              value={draft.description}
              rows={2}
              placeholder={t("abilities.form.whenPlaceholder")}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              onChange={(event) =>
                set({ description: event.target.value.replace(/\s*\n\s*/g, " ") })
              }
            />
          )}
        </Field>
        <Field label={t("abilities.form.how")} hint={t("abilities.form.howHint")}>
          {({ id, describedBy }) => (
            <Textarea
              id={id}
              name="skill-how"
              value={draft.body}
              maxLength={SKILL_BODY_MAX}
              rows={8}
              placeholder={t("abilities.form.howPlaceholder")}
              aria-describedby={describedBy}
              onChange={(event) => set({ body: event.target.value })}
              className="max-h-[45dvh]"
            />
          )}
        </Field>
      </form>
    </Sheet>
  );
}
