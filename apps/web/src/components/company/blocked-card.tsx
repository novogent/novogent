import type { Bot } from "@novogent/api/schemas/bots";
import type { BlockedCard } from "@novogent/api/schemas/hub";
import { useAnswerCard, useBlockedLine } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Textarea } from "@novogent/ui/components/field";
import { RotateCw, Send } from "lucide-react";
import { useId, useState, type FormEvent } from "react";

import { HermesSays } from "@/components/states";

export { useAnswerCard, useBlockedLine };

/** What a blocked card needs in its Bot's words, and the field and button that answer it. */
export function CardAnswer({
  card,
  bot,
}: {
  card: BlockedCard;
  bot: Pick<Bot, "name"> | undefined;
}) {
  const { t } = useTranslation();
  const fieldId = useId();
  const [text, setText] = useState("");
  const answer = useAnswerCard(card.id, bot);
  const value = text.trim();
  const failed = card.kind === "failed";
  const ready = failed || value !== "";
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (ready && !answer.isPending) answer.mutate(value);
  };
  return (
    <form onSubmit={onSubmit}>
      {card.reason && failed ? (
        <HermesSays text={card.reason} />
      ) : card.reason ? (
        <blockquote className="mt-3 rounded-lg bg-fill-2 px-3 py-2 text-subhead text-pretty break-words whitespace-pre-wrap select-text">
          {card.reason}
        </blockquote>
      ) : null}
      <label htmlFor={fieldId} className="sr-only">
        {t("company.hub.card.answerLabel", { title: card.title })}
      </label>
      <div className="mt-3 flex items-end gap-2">
        <Textarea
          id={fieldId}
          name="card-answer"
          rows={2}
          maxLength={2000}
          value={text}
          placeholder={t(
            failed ? "company.hub.card.notePlaceholder" : "company.hub.card.placeholder",
          )}
          onChange={(event) => setText(event.target.value)}
          className="min-h-12 flex-1 bg-bg py-2.5"
        />
        <Button
          type="submit"
          variant="primary"
          data-action="answer-card"
          disabled={!ready}
          busy={answer.isPending}
          icon={
            failed ? <RotateCw aria-hidden strokeWidth={2} /> : <Send aria-hidden strokeWidth={2} />
          }
        >
          {t(failed ? "company.hub.card.retry" : "company.hub.card.send")}
        </Button>
      </div>
    </form>
  );
}
