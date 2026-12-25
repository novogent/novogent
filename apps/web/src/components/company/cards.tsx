import {
  CARD_NOTE_MAX,
  CARD_REASONS,
  type BotCard,
  type CardRating,
} from "@novogent/api/schemas/cards";
import { HUB_CARD_FOLD, useHubCard, useHubCards } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { DEFAULT_BOT_HUE, hueForBot } from "@novogent/tokens";
import { Button, IconButton } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { cn } from "@novogent/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { Check, ThumbsDown, ThumbsUp } from "lucide-react";
import { useId, useState } from "react";

import { BotFace } from "@/components/bot-face";
import { Markdown } from "@/components/chat/markdown";
import { CompanyCardLink } from "@/components/company/card-link";
import { CardReplies, CardWhy } from "@/components/company/card-reply";
import { LeftOut } from "@/components/company/left-out";
import { LaterMenu } from "@/components/for-you/later-menu";
import { PutOffList } from "@/components/for-you/put-off";
import { Section } from "@/components/page";
import { useShell } from "@/components/shell/shell-context";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";
import { useBotNames } from "@/lib/use-bot-names";

/**
 * For you: the cards Bots raised (the morning brief, follow-ups and deadlines), each rated helpful
 * or not (and why not), postponed for the person alone or marked done, with Undo for the last two;
 * those they postponed fold under the list, and one that is back leads it. With
 * `hideWhenQuiet` it shows no list while no card is there, as on a phone. What the brief and the
 * person's own look left out folds under it.
 */
export function HubCards({ hideWhenQuiet = false }: { hideWhenQuiet?: boolean }) {
  const { t } = useTranslation();
  const botName = useBotNames();
  const cards = useHubCards();
  const list = cards.data?.cards ?? [];
  const away = cards.data?.putOff ?? [];
  const held = (cards.data?.later ?? 0) - away.length;
  if (hideWhenQuiet && cards.data && list.length === 0 && cards.data.later === 0)
    return <LeftOut />;

  return (
    <div id="hub-cards" aria-busy={cards.isPending}>
      <Section title={t("company.cards.title")}>
        {cards.isError ? (
          <LoadError
            message={t("company.cards.loadError")}
            retry={t("common.retry")}
            onRetry={() => void cards.refetch()}
          />
        ) : cards.isPending ? (
          <ListSkeleton label={t("common.loading")} rows={2} />
        ) : list.length === 0 ? (
          <EmptyState id="hub-cards-quiet">{t("company.cards.quiet")}</EmptyState>
        ) : (
          <ul className="space-y-3">
            {list.map((card) => (
              <CardItem key={card.id} card={card} author={botName(card.botId)} />
            ))}
          </ul>
        )}
        <PutOffList
          items={away.map((card) => ({ key: `raised:${card.id}`, until: card.showAt, item: card }))}
        >
          {(card) => ({ title: card.title, back: <CardBack card={card} /> })}
        </PutOffList>
        {held > 0 ? (
          <p className="px-1 text-footnote text-ink-2">
            {t("company.cards.later", { count: held })}
          </p>
        ) : null}
        <LeftOut />
      </Section>
    </div>
  );
}

function CardBack({ card }: { card: BotCard }) {
  const { t } = useTranslation();
  const { bringBack } = useHubCard(card);
  return (
    <Button size="sm" data-action="bring-back" onClick={bringBack}>
      {t("shell.forYou.later.back")}
    </Button>
  );
}

function CardItem({ card, author }: { card: BotCard; author: string }) {
  const { t } = useTranslation();
  const { roster } = useShell();
  const act = useHubCard(card);
  const { busy, due } = act;
  const titleId = useId();
  const bodyId = useId();
  const [open, setOpen] = useState(false);
  const row = roster.rows.find(({ id }) => id === card.botId);
  const bot = row?.bot;
  const hue = bot ? hueForBot(bot) : DEFAULT_BOT_HUE;
  const long = card.body.length > HUB_CARD_FOLD;

  return (
    <li data-card={card.id} data-kind={card.kind} aria-labelledby={titleId} className="card p-4">
      <div className="flex items-center gap-2 text-footnote text-ink-2">
        <Link
          to="/bots/$botId"
          params={{ botId: card.botId }}
          className="flex min-w-0 items-center gap-2 rounded-lg font-medium text-ink hover:underline pointer-coarse:min-h-11"
        >
          <BotFace botId={card.botId} hue={hue} size={24} />
          <span className="break-words">{author}</span>
        </Link>
        <span aria-hidden>·</span>
        <span className="shrink-0">{t(`company.cards.kind.${card.kind}`)}</span>
        {card.returned ? (
          <>
            <span aria-hidden>·</span>
            <span data-returned className="truncate">
              {t("shell.forYou.later.returned")}
            </span>
          </>
        ) : null}
      </div>
      <h3 id={titleId} className="mt-2 text-subhead font-semibold text-pretty break-words">
        {card.title}
      </h3>
      {due ? (
        <p
          data-due={due.state}
          className={cn(
            "mt-0.5 text-footnote font-medium tabular-nums",
            due.state === "overdue"
              ? "text-danger"
              : due.state === "soon"
                ? "text-accent"
                : "text-ink-2",
          )}
        >
          {due.text}
        </p>
      ) : null}
      <CardWhy card={card} />
      {card.body ? (
        <div
          id={bodyId}
          className={cn(
            "mt-2 text-subhead break-words",
            long && !open && "relative max-h-36 overflow-hidden mask-b-from-60%",
          )}
        >
          <Markdown text={card.body} />
        </div>
      ) : null}
      {long ? (
        <Button
          variant="accent"
          size="sm"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => setOpen((was) => !was)}
          className="mt-1 -ms-3"
        >
          {open ? t("company.cards.less") : t("company.cards.more")}
        </Button>
      ) : null}
      {card.taskId ? (
        <div className="mt-3">
          <CompanyCardLink cardId={card.taskId} />
        </div>
      ) : null}
      {row?.can.message ? <CardReplies card={card} author={author} /> : null}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <RateButton rating="helpful" current={card.rating} disabled={busy} onRate={act.rate} />
        <RateButton rating="not_helpful" current={card.rating} disabled={busy} onRate={act.rate} />
        <span className="flex-1" />
        <LaterMenu
          disabled={busy}
          closes={card.kind === "deadline" ? card.dueAt : null}
          onPick={act.postpone}
        />
        <Button
          variant="primary"
          name="card-done"
          disabled={busy}
          onClick={act.done}
          icon={<Check aria-hidden strokeWidth={2.25} />}
        >
          {t("company.cards.done")}
        </Button>
      </div>
      {card.rating === "not_helpful" ? <CardReason card={card} act={act} /> : null}
      {card.quieter ? (
        <p data-quieter className="mt-3 text-footnote text-pretty text-ink-2">
          {t("company.cards.quieter", { bot: author })}
        </p>
      ) : null}
    </li>
  );
}

/** What was wrong with a card that did not help: three reasons, a sentence, and never again. */
function CardReason({ card, act }: { card: BotCard; act: ReturnType<typeof useHubCard> }) {
  const { t } = useTranslation();
  const { busy, never } = act;
  const titleId = useId();
  const [note, setNote] = useState(card.note ?? "");
  const changed = note.trim() !== (card.note ?? "");
  return (
    <div
      role="group"
      aria-labelledby={titleId}
      data-card-reason
      className="mt-3 space-y-3 rounded-xl bg-fill-1 p-3"
    >
      <p id={titleId} className="text-footnote font-medium text-pretty text-ink-2">
        {t("company.cards.reason.title")}
      </p>
      <div className="flex flex-wrap gap-2 pointer-coarse:gap-y-4 pointer-coarse:py-2">
        {CARD_REASONS.map((reason) => {
          const on = card.reason === reason;
          return (
            <Button
              key={reason}
              size="sm"
              variant={on ? "primary" : "secondary"}
              aria-pressed={on}
              data-reason={reason}
              disabled={busy}
              onClick={() => act.because(reason)}
            >
              {t(`company.cards.reason.${reason}`)}
            </Button>
          );
        })}
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (changed) act.explain(note);
        }}
      >
        <Field label={t("company.cards.reason.note")}>
          {({ id }) => (
            <div className="flex items-center gap-2">
              <Input
                id={id}
                name="card-note"
                value={note}
                maxLength={CARD_NOTE_MAX}
                autoComplete="off"
                onChange={(event) => setNote(event.target.value)}
              />
              {changed ? (
                <Button type="submit" name="save-note" disabled={busy}>
                  {t("company.cards.reason.save")}
                </Button>
              ) : null}
            </div>
          )}
        </Field>
      </form>
      <Button
        variant="accent"
        size="sm"
        name="never-raise"
        busy={never.busy}
        disabled={never.kept}
        onClick={never.save}
        className="-ms-3"
      >
        {t("company.cards.never.press")}
      </Button>
    </div>
  );
}

function RateButton({
  rating,
  current,
  disabled,
  onRate,
}: {
  rating: CardRating;
  current: CardRating | null;
  disabled: boolean;
  onRate: (rating: CardRating) => void;
}) {
  const { t } = useTranslation();
  const on = current === rating;
  const Icon = rating === "helpful" ? ThumbsUp : ThumbsDown;
  const label = rating === "helpful" ? t("company.cards.helpful") : t("company.cards.notHelpful");
  return (
    <IconButton
      variant="filled"
      size="md"
      name={rating}
      aria-pressed={on}
      label={label}
      disabled={disabled}
      onClick={() => onRate(rating)}
      className={
        on ? "bg-accent-soft text-accent hover:bg-accent-soft" : "text-ink-2 hover:text-ink"
      }
    >
      <Icon aria-hidden strokeWidth={2} fill={on ? "currentColor" : "none"} />
    </IconButton>
  );
}
