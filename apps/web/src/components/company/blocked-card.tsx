import type { Bot } from "@novogent/api/schemas/bots";
import type { BlockedCard } from "@novogent/api/schemas/hub";
import { answeredCard, cardQuestions, withFiles, type CardQuestions } from "@novogent/core";
import {
  cardAnswerKey,
  laterCount,
  useAnswerCard,
  useAnswerDraft,
  useAnswerFiles,
  useBlockedLine,
  type AnswerPlace,
  type Written,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Link } from "@tanstack/react-router";
import { RotateCw, Send } from "lucide-react";
import { useId, type FormEvent } from "react";

import { AnswerWords } from "@/components/chat/answer-words";
import { QuestionsForm } from "@/components/chat/ask-card";
import { HermesSays } from "@/components/states";

export { useAnswerCard, useBlockedLine };

type Waiting = Pick<BlockedCard, "id" | "title" | "botId" | "since">;

/** Where the answer to a blocked card is kept until it is sent. */
export const cardPlace = (card: Waiting): AnswerPlace => ({
  key: cardAnswerKey(card.id, card.since),
  title: card.title,
  botId: card.botId,
  topic: null,
});

/** The one field of an answer without choices. */
export const OWN_WORDS = "text";

/** What a person wrote to a blocked card, with the files they gave, as its Bot reads it. */
export const wordsAnswer = ({ words, files }: Written): string =>
  withFiles(
    (words[OWN_WORDS] ?? "").trim(),
    (files[OWN_WORDS] ?? []).map(({ path }) => path),
  );

/**
 * The questions a blocked card asks, in the form a chat's question has; one Send answers them all,
 * as one comment on the card.
 */
export function CardQuestionsForm({
  card,
  asks,
  bot,
}: {
  card: Waiting;
  asks: CardQuestions;
  bot: Pick<Bot, "name"> | undefined;
}) {
  const { t } = useTranslation();
  const answer = useAnswerCard(card.id, bot, card.since);
  if (answer.isSuccess) return null;
  return (
    <div data-card-questions={asks.questions.length} className="mt-3 flex flex-col gap-3">
      {asks.intro ? (
        <p className="text-subhead text-pretty break-words whitespace-pre-wrap select-text">
          {asks.intro}
        </p>
      ) : null}
      {asks.questions.length === 1 ? (
        <p className="text-subhead font-medium text-pretty break-words">
          {asks.questions[0]?.text}
        </p>
      ) : null}
      <QuestionsForm
        questions={asks.questions}
        botName={bot?.name ?? t("company.hub.card.nobody")}
        busy={answer.isPending ? "send" : null}
        place={cardPlace(card)}
        onSend={(values) =>
          answer
            .mutateAsync(
              answeredCard(
                asks.questions,
                Object.fromEntries(
                  asks.questions.map(({ id }, index) => [id, values[index] ?? ""]),
                ),
              ),
            )
            .then(
              () => true,
              () => false,
            )
        }
      />
    </div>
  );
}

/** How many tasks cannot start before this one is answered; it opens to their titles. */
export function LaterWork({ card }: { card: BlockedCard }) {
  const { t } = useTranslation();
  const count = laterCount(card);
  if (count === 0) return null;
  return (
    <details data-later-work={count} className="mt-3 rounded-lg bg-fill-1 px-3 text-footnote">
      <summary className="flex min-h-11 cursor-pointer items-center font-medium select-none">
        {t("company.hub.card.later", { count })}
      </summary>
      <ul className="pb-1.5">
        {card.later?.map(({ id, title }) => (
          <li key={id}>
            <Link
              to="/board/$cardId"
              params={{ cardId: id }}
              className="flex min-h-11 items-center break-words hover:underline"
            >
              {title}
            </Link>
          </li>
        ))}
        {card.laterHidden ? (
          <li className="flex min-h-11 items-center text-ink-2">
            {t("company.hub.card.laterHidden", { count: card.laterHidden })}
          </li>
        ) : null}
      </ul>
    </details>
  );
}

/** What a blocked card needs in its Bot's words, and what answers it: a form, or a field. */
export function CardAnswer({
  card,
  bot,
}: {
  card: BlockedCard;
  bot: Pick<Bot, "name"> | undefined;
}) {
  const asks = card.kind === "failed" ? null : cardQuestions(card.reason);
  // A card that blocks again asks something new, so nothing typed for the last question stays in it.
  const key = cardAnswerKey(card.id, card.since);
  return asks ? (
    <CardQuestionsForm key={key} card={card} asks={asks} bot={bot} />
  ) : (
    <CardWords key={key} card={card} bot={bot} />
  );
}

function CardWords({ card, bot }: { card: BlockedCard; bot: Pick<Bot, "name"> | undefined }) {
  const { t } = useTranslation();
  const fieldId = useId();
  const answer = useAnswerCard(card.id, bot, card.since);
  const draft = useAnswerDraft(cardPlace(card), wordsAnswer);
  const given = useAnswerFiles(draft.written, draft.change);
  const value = wordsAnswer(draft.written);
  const failed = card.kind === "failed";
  const ready = (failed || value !== "") && !given.uploading;
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (ready && !answer.isPending)
      void draft.send(() =>
        answer.mutateAsync(value).then(
          () => true,
          () => false,
        ),
      );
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
        <AnswerWords
          id={fieldId}
          name="card-answer"
          rows={2}
          files={given.of(OWN_WORDS)}
          value={draft.written.words[OWN_WORDS] ?? ""}
          placeholder={t(
            failed ? "company.hub.card.notePlaceholder" : "company.hub.card.placeholder",
          )}
          onValue={(text) => draft.change((was) => ({ ...was, words: { [OWN_WORDS]: text } }))}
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
