import {
  ANSWER_LENGTHS,
  ANSWER_RULES_MAX,
  ANSWER_TONES,
  BOT_SOUL_MAX,
  type AnswerStyle,
} from "@novogent/api/schemas/bots";
import { answerRulesTooLong, instructionsIssue, type BotDraft } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Field, Textarea } from "@novogent/ui/components/field";
import { Segmented } from "@novogent/ui/components/segmented";
import type { ReactNode } from "react";

import { RadioGrid } from "@/components/radio-grid";

/** The choice that sets nothing: the tone its instructions give, or as long as the question needs. */
const OPEN = "open";
const TONES = [OPEN, ...ANSWER_TONES] as const;
const LENGTHS = [OPEN, ...ANSWER_LENGTHS] as const;

/** The Bot's instructions, whole and always open, whichever way of answering is chosen. */
export function InstructionsField({
  draft,
  original,
  onSoul,
}: {
  draft: BotDraft;
  /** The Bot as it is saved; left out for a new one. */
  original?: BotDraft;
  onSoul: (soul: string) => void;
}) {
  const { t } = useTranslation();
  const issue = instructionsIssue(draft, original);
  const error =
    issue === "long"
      ? t("botEditor.instructionsLong", { used: draft.soul.trim().length, max: BOT_SOUL_MAX })
      : // A new Bot has none until it has a name, which is asked for above.
        issue === "empty" && draft.name.trim()
        ? t("botEditor.instructionsEmpty")
        : null;
  return (
    <Field label={t("botEditor.instructions")} hint={t("botEditor.instructionsHint")} error={error}>
      {({ id, describedBy, invalid }) => (
        <Textarea
          id={id}
          name="instructions"
          value={draft.soul}
          onChange={(event) => onSoul(event.target.value)}
          placeholder={t("botEditor.instructionsPlaceholder")}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          rows={8}
          className="block max-h-[50dvh]"
        />
      )}
    </Field>
  );
}

/** How the Bot answers: a tone with a sample of it, a length and the person's own rules. */
export function AnswerStyleFields({
  id,
  draft,
  face,
  onStyle,
}: {
  id: string;
  draft: BotDraft;
  /** The Bot's face beside the sample. */
  face: ReactNode;
  onStyle: (style: AnswerStyle) => void;
}) {
  const { t } = useTranslation();
  const style = draft.answerStyle;
  const set = (patch: Partial<AnswerStyle>) => onStyle({ ...style, ...patch });
  return (
    <>
      <div>
        <p id={`${id}-tone`} className="mb-2 px-4 text-footnote font-semibold text-ink-2">
          {t("botEditor.tone")}
        </p>
        <RadioGrid
          labelledBy={`${id}-tone`}
          className="flex flex-wrap gap-2"
          options={TONES}
          value={style.tone ?? OPEN}
          onChange={(tone) => set({ tone: tone === OPEN ? null : tone })}
          render={(tone, selected) => (
            <span
              data-tone={tone}
              className={`flex h-11 items-center rounded-full px-4 text-subhead font-medium ${selected ? "bg-accent text-accent-ink" : "bg-fill-2 text-ink-2 hover:text-ink"}`}
            >
              {t(`botEditor.tones.${tone}`)}
            </span>
          )}
        />
        {style.tone ? (
          <div className="mt-3 flex items-end gap-2">
            {face}
            <p
              key={style.tone}
              className="animate-pop origin-bottom-left rtl:origin-bottom-right rounded-xl rounded-es-md bg-fill-2 px-3.5 py-2 text-subhead"
            >
              {t(`botEditor.samples.${style.tone}`)}
            </p>
          </div>
        ) : (
          <p className="mt-3 px-4 text-footnote text-ink-2">{t("botEditor.toneOpen")}</p>
        )}
      </div>

      <div>
        <p aria-hidden className="mb-2 px-4 text-footnote font-semibold text-ink-2">
          {t("botEditor.length")}
        </p>
        <Segmented
          legend={t("botEditor.length")}
          value={style.length ?? OPEN}
          options={LENGTHS.map((value) => ({
            value,
            label: t(`botEditor.lengths.${value}`),
            name: t(`botEditor.lengths.${value}`),
          }))}
          onChange={(length) => set({ length: length === OPEN ? null : length })}
        />
      </div>

      <Field
        label={t("botEditor.rules")}
        hint={t("botEditor.rulesHint")}
        error={
          answerRulesTooLong(draft)
            ? t("botEditor.rulesLong", { used: style.rules.trim().length, max: ANSWER_RULES_MAX })
            : null
        }
      >
        {({ id: rulesId, describedBy, invalid }) => (
          <Textarea
            id={rulesId}
            name="answer-rules"
            value={style.rules}
            onChange={(event) => set({ rules: event.target.value })}
            placeholder={t("botEditor.rulesPlaceholder")}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            rows={3}
            className="block max-h-[40dvh]"
          />
        )}
      </Field>
    </>
  );
}
