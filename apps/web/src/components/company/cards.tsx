import type { BotCard, CardRating } from "@novogent/api/schemas/cards";
import { deadlineState, postponeChoices } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { DEFAULT_BOT_HUE, hueForBot } from "@novogent/tokens";
import { Button, buttonVariants, IconButton } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Check, ChevronDown, ThumbsDown, ThumbsUp } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { toast } from "sonner";

import { BotFace } from "@/components/bot-face";
import { Markdown } from "@/components/chat/markdown";
import { CompanyCardLink } from "@/components/company/card-link";
import { Section } from "@/components/page";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/shell/menu";
import { useShell } from "@/components/shell/shell-context";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";
import { useBotNames } from "@/lib/use-bot-names";
import { client, orpc } from "@/utils/orpc";

/** A body longer than this starts folded, with a way to read it all. */
const FOLD_CHARS = 320;

function useWhen() {
  const { i18n } = useTranslation();
  return useMemo(() => {
    const format = new Intl.DateTimeFormat(i18n.language, {
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
    return (ms: number) => format.format(ms);
  }, [i18n.language]);
}

/** Saves a change to a card and keeps the Hub's list current; a failure says so and changes nothing. */
function useCardChange() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: orpc.cards.list.key() });
  return { refresh, failed: () => toast.error(t("company.cards.failed")) };
}

/**
 * For you: the cards Bots raised (the morning brief, follow-ups and deadlines), each rated helpful
 * or not, postponed to a later time or marked done, with Undo for the last two. With
 * `hideWhenQuiet` it shows nothing while no card is there, as on a phone.
 */
export function HubCards({ hideWhenQuiet = false }: { hideWhenQuiet?: boolean }) {
  const { t } = useTranslation();
  const botName = useBotNames();
  const cards = useQuery({ ...orpc.cards.list.queryOptions(), meta: { ownErrorState: true } });
  const list = cards.data?.cards ?? [];
  if (hideWhenQuiet && cards.data && list.length === 0 && cards.data.later === 0) return null;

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
        {cards.data && cards.data.later > 0 ? (
          <p className="px-4 text-footnote text-ink-2">
            {t("company.cards.later", { count: cards.data.later })}
          </p>
        ) : null}
      </Section>
    </div>
  );
}

function CardItem({ card, author }: { card: BotCard; author: string }) {
  const { t } = useTranslation();
  const { roster } = useShell();
  const when = useWhen();
  const { refresh, failed } = useCardChange();
  const titleId = useId();
  const bodyId = useId();
  const [open, setOpen] = useState(false);
  const bot = roster.rows.find((row) => row.id === card.botId)?.bot;
  const hue = bot ? hueForBot(bot) : DEFAULT_BOT_HUE;
  const long = card.body.length > FOLD_CHARS;

  const rate = useMutation({
    mutationFn: (rating: CardRating | null) => client.cards.rate({ id: card.id, rating }),
    onSuccess: () => void refresh(),
    onError: failed,
  });
  const restore = () => void client.cards.restore({ id: card.id }).then(refresh).catch(failed);
  const postpone = useMutation({
    mutationFn: (until: number) => client.cards.postpone({ id: card.id, until }),
    onSuccess: (saved) => {
      void refresh();
      toast(t("company.cards.postponedToast", { when: when(saved.showAt) }), {
        action: { label: t("company.cards.undo"), onClick: restore },
      });
    },
    onError: failed,
  });
  const done = useMutation({
    mutationFn: () => client.cards.done({ id: card.id }),
    onSuccess: () => {
      void refresh();
      toast(t("company.cards.doneToast"), {
        action: { label: t("company.cards.undo"), onClick: restore },
      });
    },
    onError: failed,
  });
  const busy = rate.isPending || postpone.isPending || done.isPending;
  const due = card.dueAt === null ? null : deadlineState(card.dueAt, Date.now());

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
      </div>
      <h3 id={titleId} className="mt-2 text-subhead font-semibold text-pretty break-words">
        {card.title}
      </h3>
      {card.dueAt !== null ? (
        <p
          data-due={due}
          className={cn(
            "mt-0.5 text-footnote font-medium tabular-nums",
            due === "overdue" ? "text-danger" : due === "soon" ? "text-accent" : "text-ink-2",
          )}
        >
          {t(due === "overdue" ? "company.cards.overdue" : "company.cards.due", {
            when: when(card.dueAt),
          })}
        </p>
      ) : null}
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
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <RateButton
          rating="helpful"
          current={card.rating}
          disabled={busy}
          onRate={(next) => rate.mutate(next)}
        />
        <RateButton
          rating="not_helpful"
          current={card.rating}
          disabled={busy}
          onRate={(next) => rate.mutate(next)}
        />
        <span className="flex-1" />
        <PostponeMenu disabled={busy} onPick={(until) => postpone.mutate(until)} />
        <Button
          variant="primary"
          name="card-done"
          disabled={busy}
          onClick={() => done.mutate()}
          icon={<Check aria-hidden strokeWidth={2.25} />}
        >
          {t("company.cards.done")}
        </Button>
      </div>
    </li>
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
  onRate: (next: CardRating | null) => void;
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
      onClick={() => onRate(on ? null : rating)}
      className={
        on ? "bg-accent-soft text-accent hover:bg-accent-soft" : "text-ink-2 hover:text-ink"
      }
    >
      <Icon aria-hidden strokeWidth={2} fill={on ? "currentColor" : "none"} />
    </IconButton>
  );
}

/** Later: a menu of when the card comes back, each time worked out at the moment it is picked. */
function PostponeMenu({
  disabled,
  onPick,
}: {
  disabled: boolean;
  onPick: (until: number) => void;
}) {
  const { t } = useTranslation();
  return (
    <Menu>
      <MenuTrigger data-action="postpone" disabled={disabled} className={buttonVariants()}>
        {t("company.cards.putOff")}
        <ChevronDown aria-hidden className="text-ink-2" strokeWidth={2} />
      </MenuTrigger>
      <MenuContent align="end">
        {postponeChoices(new Date()).map((each) => (
          <MenuItem
            key={each.choice}
            data-choice={each.choice}
            onClick={() => {
              const now = postponeChoices(new Date()).find((one) => one.choice === each.choice);
              if (now) onPick(now.until);
            }}
          >
            {t(`company.cards.postpone.${each.choice}`)}
          </MenuItem>
        ))}
      </MenuContent>
    </Menu>
  );
}
