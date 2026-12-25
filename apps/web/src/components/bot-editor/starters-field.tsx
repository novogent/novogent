import {
  STARTER_LABEL_MAX,
  STARTER_MESSAGE_MAX,
  type Starter,
} from "@novogent/api/schemas/starters";
import { editStarter, halfWritten, starterRows } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Input, Textarea } from "@novogent/ui/components/field";
import { useId } from "react";

/** The ways to start a chat with the Bot: three buttons, each with the message it puts in the box. */
export function StartersField({
  starters,
  onChange,
}: {
  starters: readonly Starter[];
  onChange: (starters: Starter[]) => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <div role="group" aria-labelledby={`${id}-title`} aria-describedby={`${id}-hint`}>
      <p id={`${id}-title`} className="text-subhead font-medium text-ink">
        {t("botEditor.starters.title")}
      </p>
      <p id={`${id}-hint`} className="mt-1 text-footnote text-pretty text-ink-2">
        {t("botEditor.starters.hint")}
      </p>
      <ol className="mt-3 flex flex-col gap-4">
        {starterRows(starters).map((starter, row) => {
          const note = halfWritten(starter)
            ? t("botEditor.starters.half")
            : starter.needs && starter.label
              ? starter.needs === "mail" || starter.needs === "calendar"
                ? t(`botEditor.starters.needs.${starter.needs}`)
                : t("botEditor.starters.needs.other", { name: starter.needs })
              : null;
          const number = row + 1;
          return (
            // The rows have fixed places, and a row's own text changes as it is written.
            <li key={row} data-starter={number} className="flex flex-col gap-2">
              <Input
                name={`starter-label-${number}`}
                value={starter.label}
                onChange={(event) =>
                  onChange(editStarter(starters, row, { label: event.target.value }))
                }
                aria-label={t("botEditor.starters.label", { number })}
                aria-describedby={note ? `${id}-note-${number}` : undefined}
                placeholder={t("botEditor.starters.labelPlaceholder")}
                maxLength={STARTER_LABEL_MAX}
                autoComplete="off"
              />
              <Textarea
                name={`starter-message-${number}`}
                value={starter.message}
                onChange={(event) =>
                  onChange(editStarter(starters, row, { message: event.target.value }))
                }
                aria-label={t("botEditor.starters.message", { number })}
                aria-describedby={note ? `${id}-note-${number}` : undefined}
                placeholder={t("botEditor.starters.messagePlaceholder")}
                maxLength={STARTER_MESSAGE_MAX}
                rows={2}
                className="block max-h-[30dvh] min-h-20"
              />
              {note ? (
                <p
                  id={`${id}-note-${number}`}
                  className="px-1 text-footnote text-pretty text-ink-2"
                >
                  {note}
                </p>
              ) : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
