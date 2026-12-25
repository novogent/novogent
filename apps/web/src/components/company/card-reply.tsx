import type { BotCard } from "@novogent/api/schemas/cards";
import { sourceList, useCardReply } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Textarea } from "@novogent/ui/components/field";
import { cn } from "@novogent/ui/lib/utils";
import { useNavigate } from "@tanstack/react-router";
import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";

import { Markdown } from "@/components/chat/markdown";
import { useSentFrom } from "@/lib/sent-from";

/** Why the Bot raised the card and where it comes from, folded under the title. */
export function CardWhy({ card }: { card: Pick<BotCard, "why" | "sources"> }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const id = useId();
  if (!card.why && card.sources.length === 0) return null;
  return (
    <div data-card-why className="mt-1">
      <Button
        variant="accent"
        size="sm"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((was) => !was)}
        className="-ms-3"
      >
        {t(card.why ? "company.cards.why" : "company.cards.sources")}
        <ChevronDown aria-hidden className={cn("transition-transform", open && "rotate-180")} />
      </Button>
      <div id={id} hidden={!open} className="mt-1 rounded-xl bg-fill-1 px-3.5 py-3">
        {card.why ? <p className="text-subhead text-pretty break-words">{card.why}</p> : null}
        {card.sources.length > 0 ? (
          <div data-card-sources className={cn("text-footnote", card.why && "mt-2")}>
            {card.why ? (
              <p className="font-medium text-ink-2">{t("company.cards.sources")}</p>
            ) : null}
            <Markdown text={sourceList(card.sources)} />
          </div>
        ) : null}
      </div>
    </div>
  );
}

/**
 * The answers a Bot offers on its card, and the person's own words. Either opens a new topic with
 * the Bot that starts with the card, and the card closes. Shown to whoever may message the Bot.
 */
export function CardReplies({ card, author }: { card: BotCard; author: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [words, setWords] = useState<string | null>(null);
  const reply = useCardReply(card, {
    mark: useSentFrom(),
    open: (topic) =>
      void navigate({ to: "/bots/$botId", params: { botId: card.botId }, search: { topic } }),
    // A press on an offered answer leaves the words somebody began to write in the box.
    back: (refused) => setWords((was) => (was?.trim() ? was : refused)),
  });
  const own = words?.trim() ?? "";
  return (
    <div data-card-replies className="mt-3">
      <div className="flex flex-col gap-2 min-[600px]:flex-row min-[600px]:flex-wrap">
        {card.replies.map((each) => (
          <Button
            key={each}
            data-reply
            disabled={reply.busy}
            onClick={() => reply.send(each)}
            className="max-w-full"
          >
            <span className="truncate">{each}</span>
          </Button>
        ))}
        {words === null ? (
          <Button
            variant="accent"
            data-reply-own
            disabled={reply.busy}
            onClick={() => setWords("")}
          >
            {t("company.cards.reply.own")}
          </Button>
        ) : null}
      </div>
      {words === null ? null : (
        <form
          className="mt-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (own && !reply.busy) reply.send(own);
          }}
        >
          <Field
            label={t("company.cards.reply.label", { bot: author })}
            hint={t("company.cards.reply.hint", { bot: author })}
          >
            {({ id, describedBy }) => (
              <Textarea
                id={id}
                aria-describedby={describedBy}
                name="card-reply"
                autoFocus
                rows={2}
                maxLength={4000}
                value={words}
                onChange={(event) => setWords(event.target.value)}
              />
            )}
          </Field>
          <div className="mt-2 flex justify-end gap-2">
            <Button disabled={reply.busy} onClick={() => setWords(null)}>
              {t("company.cards.reply.cancel")}
            </Button>
            <Button variant="primary" type="submit" busy={reply.busy} disabled={!own}>
              {t("company.cards.reply.send")}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
