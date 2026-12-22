import type { Routine } from "@novogent/api/schemas/routines";
import {
  checkInput,
  describeWhen,
  draftClock,
  draftProblem,
  draftWhen,
  editDraft,
  updateInput,
  type RoutineDraft,
  type WhenKind,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Input, Textarea } from "@novogent/ui/components/field";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useState } from "react";
import { toast } from "sonner";

import { Sheet } from "@/components/bot-page/sheet";
import { client, orpc } from "@/utils/orpc";

import { CheckField, Field } from "./controls";
import { useFailureText, useRoutineWords } from "./use-words";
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
  const queryClient = useQueryClient();
  const failureText = useFailureText();
  const words = useRoutineWords();
  const formId = useId();
  const nameId = useId();
  const whatId = useId();
  const [draft, setDraft] = useState<RoutineDraft>(() => editDraft(routine, Date.now()));
  const [name, setName] = useState(routine.name);
  const [failure, setFailure] = useState<string | null>(null);
  const choices = useQuery({
    ...orpc.routines.choices.queryOptions({ input: { botId: routine.botId } }),
    enabled: open,
    staleTime: 10 * 60_000,
    meta: { ownErrorState: true },
  });
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const owner = access.data?.superadmin === true;
  const save = useMutation({
    // The check first: a refused one leaves the rest of the routine as it was.
    mutationFn: async () => {
      const check = owner ? checkInput(draft, routine) : null;
      if (check) await client.routines.setCheck(check);
      return client.routines.update(updateInput(draft, routine, name));
    },
  });

  // Each opening starts from the routine as it is now.
  useEffect(() => {
    if (!open) return;
    setDraft(editDraft(routine, Date.now()));
    setName(routine.name);
    setFailure(null);
    // Only an opening resets the form; a refetch while it is open must not undo the person's edits.
  }, [open]);

  const kinds: WhenKind[] =
    editDraft(routine, 0).kind === "keep"
      ? ["keep", "time", "every", "once"]
      : ["time", "every", "once"];
  const problem = name.trim()
    ? draftProblem(draft, { now: Date.now(), needsInstruction: true })
    : "instruction";
  const when = draftWhen(draft);

  const submit = () => {
    if (problem || save.isPending) return;
    setFailure(null);
    save.mutate(undefined, {
      onSuccess: () => {
        void queryClient.invalidateQueries({ queryKey: orpc.routines.key() });
        toast.success(t("routines.saved"));
        onOpenChange(false);
      },
      onError: (error) => setFailure(failureText(error, t("routines.saveFailed"))),
    });
  };

  const footer = (
    <div>
      {failure ? (
        <p role="alert" className="mb-2.5 text-center text-footnote text-danger">
          {failure}
        </p>
      ) : when ? (
        <p className="mb-2.5 text-center text-footnote text-ink-2" aria-live="polite">
          {t(`routines.form.footnote.${draft.result}`, {
            schedule: describeWhen(when, words.words, draftClock(draft, words.now, routine)),
            name: botName,
          })}
        </p>
      ) : null}
      <Button
        type="submit"
        form={formId}
        variant="primary"
        size="lg"
        disabled={Boolean(problem)}
        busy={save.isPending}
      >
        {save.isPending ? t("routines.form.saving") : t("routines.form.save")}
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
          submit();
        }}
      >
        <Field label={t("routines.form.name")} labelFor={nameId}>
          <Input
            id={nameId}
            value={name}
            maxLength={80}
            required
            autoComplete="off"
            onChange={(event) => setName(event.target.value)}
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
          kinds={kinds}
          keepText={
            routine.schedule.kind === "other" ? routine.schedule.text : words.schedule(routine)
          }
          botName={botName}
          channels={choices.data?.channels ?? []}
          review={choices.data?.review === true}
          past={problem === "past"}
        />
        {owner ? (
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
