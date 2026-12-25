import type { GoalView } from "@novogent/api/schemas/goals";
import { useMarkGoal } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Textarea } from "@novogent/ui/components/field";
import { Segmented } from "@novogent/ui/components/segmented";
import { useId, type FormEvent } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { GoalStateMark } from "@/components/company/goal-state";
import { useRosterWords } from "@/components/roster/words";

/**
 * A goal's state under its figures: the mark, who set it by hand with their note, and the button
 * that sets it; for a goal nobody said the good way of, the way to say it.
 */
export function GoalStateLine({
  goal,
  onMark,
  onEdit,
}: {
  goal: GoalView;
  onMark: () => void;
  onEdit: () => void;
}) {
  const { t } = useTranslation();
  const { time } = useRosterWords();
  const { standing, hand } = goal;
  return (
    <div className="mt-4 flex flex-col gap-1.5 border-t border-line pt-3.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {standing ? (
          <>
            <span className="sr-only">{t("company.goals.stateLabel")}: </span>
            <GoalStateMark standing={standing} pill />
          </>
        ) : (
          <p className="min-w-0 flex-1 basis-48 text-footnote text-pretty text-ink-2 compact:text-subhead">
            {t("company.goals.unsaid")}
          </p>
        )}
        <span className="ms-auto flex gap-2">
          {goal.kind === null ? (
            <Button size="sm" data-action="say-goal-kind" onClick={onEdit}>
              {t("company.goals.say")}
              <span className="sr-only"> {goal.title}</span>
            </Button>
          ) : null}
          <Button size="sm" data-action="mark-goal" onClick={onMark}>
            {t("company.goals.hand.action")}
            <span className="sr-only"> {goal.title}</span>
          </Button>
        </span>
      </div>
      {hand ? (
        <p data-goal-hand className="text-footnote text-pretty break-words compact:text-subhead">
          {hand.note}
          <span className="block text-caption text-ink-2 compact:text-footnote">
            {hand.by
              ? t("company.goals.hand.by", { name: hand.by, time: time(hand.at, Date.now()) })
              : t("company.goals.hand.byNobody", { time: time(hand.at, Date.now()) })}
          </span>
        </p>
      ) : null}
    </div>
  );
}

/** Gives a goal a state by hand with why, or lets its number decide again. */
export function GoalStateSheet({
  goal,
  open,
  onOpenChange,
}: {
  goal: GoalView;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const formId = useId();
  const form = useMarkGoal({ goal, onDone: () => onOpenChange(false) });
  const onSave = (event: FormEvent) => {
    event.preventDefault();
    form.save();
  };
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("company.goals.hand.title")}
      description={t("company.goals.hand.explain")}
      footer={
        <div className="space-y-2">
          <Button
            variant="primary"
            size="lg"
            type="submit"
            form={formId}
            disabled={!form.ready}
            busy={form.saving}
          >
            {t("company.goals.hand.save")}
          </Button>
          {goal.hand ? (
            <Button
              size="lg"
              data-action="clear-goal-state"
              disabled={form.saving}
              onClick={form.clear}
            >
              {t("company.goals.hand.clear")}
            </Button>
          ) : null}
        </div>
      }
    >
      <form id={formId} onSubmit={onSave} className="space-y-5">
        <Segmented
          legend={t("company.goals.hand.state")}
          value={form.state}
          onChange={form.setState}
          options={(["onTrack", "atRisk", "behind"] as const).map((value) => ({
            value,
            label: t(`company.goals.state.${value}`),
            name: t(`company.goals.state.${value}`),
          }))}
        />
        <Field label={t("company.goals.hand.note")} hint={t("company.goals.hand.noteHint")}>
          {({ id, describedBy }) => (
            <Textarea
              id={id}
              name="note"
              maxLength={300}
              value={form.note}
              aria-describedby={describedBy}
              onChange={(event) => form.setNote(event.target.value)}
            />
          )}
        </Field>
      </form>
    </Sheet>
  );
}
