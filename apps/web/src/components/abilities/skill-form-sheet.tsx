import {
  SKILL_BODY_MAX,
  SKILL_DESCRIPTION_MAX,
  SKILL_NEW_NAME_MAX,
} from "@novogent/api/schemas/abilities";
import { readableName, skillNameFor } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Input, Textarea } from "@novogent/ui/components/field";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useId, useState, type FormEvent } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { client, orpc } from "@/utils/orpc";

import { rereadSkills, useSkillUndo } from "./use-skill-undo";

/** A piece of know-how as it is saved. */
export interface SavedSkill {
  name: string;
  description: string;
  body: string;
  version: string;
  /** Whether it is the company's, so a change reaches every Bot that uses it. */
  company: boolean;
}

interface Draft {
  title: string;
  description: string;
  body: string;
  /** The text the person started from. */
  version: string;
}

const codeOf = (error: unknown) => (error instanceof ORPCError ? String(error.code) : null);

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
  const queryClient = useQueryClient();
  const formId = useId();
  const { offer } = useSkillUndo(botId);
  const start: Draft = {
    title: "",
    description: saved?.description ?? "",
    body: saved?.body ?? "",
    version: saved?.version ?? "",
  };
  const [typed, setTyped] = useState<Draft | null>(null);
  const draft = typed ?? start;
  const set = (patch: Partial<Draft>) => setTyped({ ...draft, ...patch });
  const policy = useQuery({
    ...orpc.company.policy.queryOptions(),
    enabled: open && !saved,
    meta: { ownErrorState: true },
  });
  const forCompany = saved ? saved.company : policy.data?.policy.reviewBot === botId;

  const skill = saved?.name ?? skillNameFor(draft.title);
  const description = draft.description.trim();
  const body = draft.body.trim();
  const isTaken = !saved && taken.includes(skill);
  // Hermes keeps a longer description it already had, but takes no new one.
  const tooLong = description.length > SKILL_DESCRIPTION_MAX && description !== saved?.description;
  const changed = !saved || description !== saved.description || body !== saved.body.trim();
  const ready = skill !== "" && description !== "" && body !== "" && !isTaken && !tooLong;

  const save = useMutation({
    mutationFn: () =>
      saved
        ? client.abilities.saveSkill({
            botId,
            name: skill,
            description,
            body,
            version: draft.version,
          })
        : client.abilities.createSkill({ botId, name: skill, description, body }),
    onSuccess: ({ undo }) => {
      setTyped(null);
      onOpenChange(false);
      const title = readableName(skill);
      offer(
        t(
          saved
            ? "abilities.form.saved"
            : forCompany
              ? "abilities.form.addedForAll"
              : "abilities.form.added",
          { name, title },
        ),
        skill,
        undo,
      );
    },
    onSettled: () => rereadSkills(queryClient),
  });
  const code = codeOf(save.error);
  const overtaken = code === "SKILL_CHANGED";
  const failure = !save.isError
    ? null
    : overtaken
      ? t("abilities.form.overtaken")
      : code === "SKILL_TAKEN"
        ? t("abilities.form.taken", { title: readableName(skill) })
        : code === "SKILL_REFUSED" && save.error.message
          ? t("abilities.form.refused", { reason: save.error.message })
          : t("abilities.form.failed");

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!ready || !changed || save.isPending) return;
    // A second press puts the person's text in place of the newer one they were told about.
    if (overtaken && saved) setTyped({ ...draft, version: saved.version });
    save.mutate();
  };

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
      description={forCompany ? t("abilities.form.forAll") : t("abilities.form.forOne", { name })}
      footer={
        <>
          {failure ? (
            <p role="alert" className="mb-2.5 text-center text-footnote text-pretty text-danger">
              {failure}
            </p>
          ) : null}
          <div className="flex gap-2">
            {saved && typed && changed ? (
              <Button
                size="lg"
                onClick={() => {
                  setTyped(null);
                  save.reset();
                }}
                data-discard-skill
                className="flex-1"
              >
                {t("abilities.form.discard")}
              </Button>
            ) : null}
            <Button
              variant="primary"
              size="lg"
              type="submit"
              form={formId}
              name="save-skill"
              busy={save.isPending}
              disabled={!ready || !changed}
              className="flex-1"
            >
              {saved ? t("abilities.form.save") : t("abilities.form.add")}
            </Button>
          </div>
        </>
      }
    >
      <form id={formId} onSubmit={submit} className="space-y-5" noValidate>
        {saved ? null : (
          <Field
            label={t("abilities.form.name")}
            hint={
              skill ? t("abilities.form.savedAs", { value: skill }) : t("abilities.form.nameHint")
            }
            error={isTaken ? t("abilities.form.taken", { title: readableName(skill) }) : null}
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
          error={
            tooLong
              ? t("abilities.form.whenLong", {
                  used: description.length,
                  max: SKILL_DESCRIPTION_MAX,
                })
              : null
          }
          aside={
            <span aria-hidden className="text-footnote text-ink-2 tabular-nums">
              {`${description.length}/${SKILL_DESCRIPTION_MAX}`}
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
