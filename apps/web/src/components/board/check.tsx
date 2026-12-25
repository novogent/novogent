import type { CardVerdict, CardView } from "@novogent/api/schemas/board";
import type { Bot } from "@novogent/api/schemas/bots";
import { checkStory, doneLines, doneProblem, type CheckDraft } from "@novogent/core";
import { useProposedChecker, useWhen } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Field, Textarea } from "@novogent/ui/components/field";
import { Select } from "@novogent/ui/components/select";
import { Check, TriangleAlert, X } from "lucide-react";

import { BotFace } from "@/components/bot-face";
import { useBotOptions } from "@/components/bot-options";
import { Notice } from "@/components/states";

/**
 * What done means for a card and, once it says something, the Bot that checks it. Nobody checks it
 * until a person or a Bot asks for it.
 */
export function CheckFields({
  value,
  onChange,
  maker,
  bots,
}: {
  value: CheckDraft;
  onChange: (next: CheckDraft) => void;
  /** The Bot that does the work, which cannot check it; empty for nobody yet. */
  maker: string;
  bots: Bot[];
}) {
  const { t } = useTranslation();
  const proposed = useProposedChecker(bots, maker);
  const option = useBotOptions(bots.filter((bot) => bot.id !== maker));
  const options = [
    { value: "", label: t("board.check.nobody") },
    ...option.filter((each) => each.value === proposed?.id),
    ...option.filter((each) => each.value !== proposed?.id),
  ];
  const problem = doneProblem(value.text);
  return (
    <>
      <Field
        label={t("board.check.doneWhen")}
        hint={t("board.check.doneWhenHint")}
        error={problem ? t(`board.check.${problem}`) : null}
      >
        {({ id, describedBy, invalid }) => (
          <Textarea
            id={id}
            name="doneWhen"
            value={value.text}
            rows={3}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            onChange={(event) => onChange({ ...value, text: event.target.value })}
          />
        )}
      </Field>
      {doneLines(value.text).length > 0 ? (
        <Field
          label={t("board.check.by")}
          hint={
            proposed && !value.checker
              ? t("board.check.proposed", { bot: proposed.name })
              : t("board.check.byHint")
          }
        >
          {({ id, describedBy }) => (
            <Select
              id={id}
              name="checkedBy"
              value={value.checker === maker ? "" : value.checker}
              aria-describedby={describedBy}
              options={options}
              onValueChange={(checker) => onChange({ ...value, checker })}
            />
          )}
        </Field>
      ) : null}
    </>
  );
}

/** What done means for the card, and who checks it. */
export function DoneWhen({ card, bots }: { card: CardView; bots: Bot[] }) {
  const { t } = useTranslation();
  const checker = bots.find((bot) => bot.id === card.check?.botId);
  const open = card.status !== "done" && card.status !== "archived";
  return (
    <>
      <ul className="space-y-1.5 rounded-xl bg-elevated px-3.5 py-3 text-subhead select-text compact:text-body">
        {card.doneWhen.map((line, index) => (
          <li key={`${index} ${line}`} className="flex items-baseline gap-2.5">
            <span
              aria-hidden
              className="size-1.5 shrink-0 -translate-y-0.5 rounded-full bg-ink-3"
            />
            <span className="min-w-0 flex-1 break-words">{line}</span>
          </li>
        ))}
      </ul>
      {card.check ? (
        <p
          data-checked-by={card.check.botId}
          className="mt-2 flex items-center gap-2 text-footnote text-ink-2 compact:text-subhead"
        >
          {checker ? <BotFace botId={checker.id} hue={hueForBot(checker)} size={24} still /> : null}
          <span className="min-w-0 break-words">
            {t("board.check.checks", { bot: checker?.name ?? t("board.unknownBot") })}
          </span>
        </p>
      ) : null}
      {card.check && !card.check.able && open ? (
        <Notice
          role="status"
          tone="warning"
          className="mt-2"
          icon={<TriangleAlert strokeWidth={2} />}
        >
          {t("board.check.unable")}
        </Notice>
      ) : null}
    </>
  );
}

/** One check: who did it, how it ended, and each line met or not with what shows it. */
function Verdict({ verdict, bots }: { verdict: CardVerdict; bots: Bot[] }) {
  const { t } = useTranslation();
  const when = useWhen();
  const checker = bots.find((bot) => bot.id === verdict.botId);
  const met = verdict.lines.filter((line) => line.met).length;
  return (
    <li data-verdict={verdict.passed ? "met" : "open"} className="px-3.5 py-3">
      <p className="flex items-baseline justify-between gap-3 text-footnote compact:text-subhead">
        <span className="min-w-0 font-semibold break-words">
          {t(verdict.passed ? "board.check.accepted" : "board.check.returned", {
            bot: checker?.name ?? t("board.unknownBot"),
            met,
            total: verdict.lines.length,
          })}
        </span>
        <span className="shrink-0 text-caption text-ink-3 tabular-nums compact:text-footnote">
          {when.stamp(verdict.at)}
        </span>
      </p>
      <ul className="mt-2 space-y-2">
        {verdict.lines.map((line, index) => (
          <li key={`${index} ${line.text}`} className="flex items-start gap-2.5">
            {line.met ? (
              <Check
                aria-hidden
                className="mt-0.5 size-4 shrink-0 text-success"
                strokeWidth={2.4}
              />
            ) : (
              <X aria-hidden className="mt-0.5 size-4 shrink-0 text-danger" strokeWidth={2.4} />
            )}
            <span className="min-w-0 flex-1 text-footnote break-words select-text compact:text-subhead">
              <span className="sr-only">
                {t(line.met ? "board.check.met" : "board.check.open")}
              </span>
              {line.text}
              <span className="mt-0.5 block text-ink-2">{line.proof}</span>
            </span>
          </li>
        ))}
      </ul>
    </li>
  );
}

/** How the card's work was checked, check by check; a card done unchecked says so. */
export function CheckStory({ card, bots }: { card: CardView; bots: Bot[] }) {
  const { t } = useTranslation();
  const { verdicts, unchecked } = checkStory(card);
  return (
    <>
      {verdicts.length > 0 ? (
        <ol className="divide-y divide-line rounded-xl bg-elevated">
          {verdicts.map((verdict) => (
            <Verdict key={verdict.id} verdict={verdict} bots={bots} />
          ))}
        </ol>
      ) : null}
      {unchecked ? (
        <p
          data-unchecked
          className="mt-2 text-footnote text-pretty text-ink-2 compact:text-subhead"
        >
          {t(verdicts.length > 0 ? "board.check.doneOpen" : "board.check.doneUnchecked")}
        </p>
      ) : null}
    </>
  );
}
