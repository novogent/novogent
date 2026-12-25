import type { ChoiceSet } from "@novogent/api/schemas/card-choices";
import { useChoiceWords, usePressChoice, useWhen } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { useId } from "react";

import { useBoardBots } from "./live";

/**
 * The choices a Bot put under its comment: each with what a press does in one line, before it is
 * pressed. A pressed one stays as who did it and when, with Undo; one the task moved past is off.
 */
export function CommentChoices({ cardId, set }: { cardId: string; set: ChoiceSet }) {
  const { t } = useTranslation();
  const { bots } = useBoardBots();
  const when = useWhen();
  const id = useId();
  const { press, undo } = usePressChoice(cardId);
  const { label, effect } = useChoiceWords(
    (botId) => bots.find((bot) => bot.id === botId)?.name ?? t("board.unknownBot"),
  );
  const busy = press.isPending || undo.isPending;
  const { pressed } = set;
  const chosen = pressed && set.options[pressed.index];
  if (pressed && chosen)
    return (
      <div
        data-choices={set.id}
        data-pressed={pressed.index}
        className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1"
      >
        <p role="status" className="min-w-0 flex-1 text-footnote text-pretty text-ink-2">
          {t("work.choices.pressed", {
            choice: label(chosen),
            name: pressed.by ?? t("work.choices.somebody"),
            time: when.stamp(pressed.at),
          })}
        </p>
        <Button
          size="sm"
          data-action="undo-choice"
          disabled={busy}
          onClick={() => undo.mutate(set.id)}
        >
          {t("company.cards.undo")}
        </Button>
      </div>
    );
  return (
    <ul data-choices={set.id} className="mt-2 flex flex-col gap-2">
      {set.options.map((option, index) => (
        <li key={index} className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Button
            data-action="press-choice"
            data-state={option.state}
            aria-describedby={`${id}-${index}`}
            disabled={busy || option.state !== "open"}
            onClick={() => press.mutate({ id: set.id, index })}
            className="h-auto min-h-11 max-w-full py-1.5 text-start whitespace-normal compact:min-h-9"
          >
            {label(option)}
          </Button>
          <p id={`${id}-${index}`} className="min-w-40 flex-1 text-footnote text-pretty text-ink-2">
            {effect(option)}
          </p>
        </li>
      ))}
    </ul>
  );
}
