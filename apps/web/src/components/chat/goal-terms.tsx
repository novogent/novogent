import type { Goal } from "@novogent/api/schemas/chat";
import { GOAL_TERMS, type BotChat } from "@novogent/core";
import { useGoalTerms } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Textarea } from "@novogent/ui/components/field";
import { Target } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Sheet } from "@/components/bot-page/sheet";
import { Notice } from "@/components/states";

const TERM_MAX = 1000;

/** What ends a goal, each term with its words; nothing for a goal without any. */
export function GoalTermList({ goal }: { goal: Goal }) {
  const { t } = useTranslation();
  const said = GOAL_TERMS.filter((term) => goal.terms[term]);
  if (said.length === 0) return null;
  return (
    <dl className="flex flex-col gap-1.5" data-goal-terms>
      {said.map((term) => (
        <div key={term} data-goal-term={term}>
          <dt className="text-caption text-ink-2">{t(`chat.goal.terms.${term}`)}</dt>
          <dd className="text-footnote text-pretty [overflow-wrap:anywhere]">{goal.terms[term]}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A goal just set, with what the Bot wrote from the sentence; the header's chip has it afterwards. */
export function GoalCard({ goal, onEdit }: { goal: Goal; onEdit: () => void }) {
  const { t } = useTranslation();
  return (
    <Notice icon={<Target />} data-goal-card>
      <p className="font-medium [overflow-wrap:anywhere]">{goal.title}</p>
      <div className="mt-2">
        <GoalTermList goal={goal} />
      </div>
      <Button size="sm" className="mt-2.5" data-action="goal-terms" onClick={onEdit}>
        {t("chat.goal.terms.edit")}
      </Button>
    </Notice>
  );
}

/** Reads and changes what ends the chat's goal. */
export function GoalSheet({
  goal,
  chat,
  onClose,
}: {
  goal: Goal;
  chat: Pick<BotChat, "command" | "send">;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [terms, setTerms] = useState(goal.terms);
  const { busy, save } = useGoalTerms(chat);
  const changed = GOAL_TERMS.some((term) => terms[term].trim() !== goal.terms[term]);
  return (
    <Sheet
      open
      onOpenChange={onClose}
      title={t("chat.goal.terms.title")}
      description={goal.title}
      footer={
        <Button
          variant="primary"
          size="lg"
          data-action="goal-save"
          disabled={!changed}
          busy={busy}
          onClick={() =>
            void save(goal.title, terms).then(onClose, () => toast.error(t("chat.goal.failed")))
          }
        >
          {t("chat.goal.terms.save")}
        </Button>
      }
    >
      <div className="flex flex-col gap-4 pt-1">
        {goal.check && !goal.check.met ? (
          <p className="text-footnote text-pretty text-ink-2">
            {t("chat.goal.missing", { reason: goal.check.reason })}
          </p>
        ) : null}
        {GOAL_TERMS.map((term) => (
          <Field key={term} label={t(`chat.goal.terms.${term}`)}>
            {(field) => (
              <Textarea
                id={field.id}
                name={`goal-${term}`}
                className="min-h-11 compact:min-h-11"
                maxLength={TERM_MAX}
                placeholder={t(`chat.goal.terms.${term}Example`)}
                value={terms[term]}
                onChange={(event) => setTerms((all) => ({ ...all, [term]: event.target.value }))}
              />
            )}
          </Field>
        ))}
        <p className="text-footnote text-pretty text-ink-2">{t("chat.goal.terms.again")}</p>
      </div>
    </Sheet>
  );
}
