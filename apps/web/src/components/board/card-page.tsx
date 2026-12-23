import type { Bot } from "@novogent/api/schemas/bots";
import {
  cardStatusSchema,
  type CardEvent,
  type CardHold,
  type CardStatus,
  type CardView,
} from "@novogent/api/schemas/board";
import { cardMoves } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import {
  Button,
  buttonVariants,
  IconButton,
  iconButtonVariants,
} from "@novogent/ui/components/button";
import { Field, Input, Textarea } from "@novogent/ui/components/field";
import { Select } from "@novogent/ui/components/select";
import { cn } from "@novogent/ui/lib/utils";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  Archive,
  ChevronDown,
  Clock,
  Infinity as GoalIcon,
  Maximize2,
  PencilLine,
  TriangleAlert,
  X,
} from "lucide-react";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";

import { BotFace } from "@/components/bot-face";
import { useBotOptions } from "@/components/bot-options";
import { Sheet } from "@/components/bot-page/sheet";
import { useAnswerCard } from "@/components/company/blocked-card";
import { Page } from "@/components/page";
import { PersonMark } from "@/components/person-mark";
import { Menu, MenuContent, MenuTrigger } from "@/components/shell/menu";
import { EmptyState, ListSkeleton, LoadError, Notice } from "@/components/states";
import { orpc } from "@/utils/orpc";

import { AddCardWait, CardFiles, Plan, plannable, useWaits } from "./card-plan";
import { useBoardBots, useBoardLive } from "./live";
import { BlockSheet, errorCode, MoveItems, useCardChange, useMoveCard } from "./moves";
import { CardFace, StatusChip, StatusMark, useWhen } from "./parts";

/** The id of the card open beside the board, which its card on the board says it controls. */
export const CARD_PANEL = "card-panel";

/** Where a card opens from inside another: beside the board in the panel, or as its own page. */
type Place = "panel" | "page";

/** A pill a person picks from (who does the card, where it moves), on the ground's own grey. */
const PICK =
  "pressable flex h-11 min-w-0 items-center gap-2 rounded-full bg-elevated text-subhead font-medium hover:bg-elevated-hover disabled:pointer-events-none disabled:opacity-50 data-popup-open:bg-elevated-hover compact:h-10 compact:text-body";

/** A small heading and its block, the card's one section style: `h3` in the panel, `h2` on a page. */
function Block({
  title,
  id,
  place,
  children,
}: {
  title: string;
  id: string;
  place: Place;
  children: ReactNode;
}) {
  const Heading = place === "panel" ? "h3" : "h2";
  return (
    <section id={id} aria-labelledby={`${id}-title`}>
      <Heading
        id={`${id}-title`}
        className="mt-5 mb-2 text-footnote font-semibold text-ink-2 compact:text-subhead"
      >
        {title}
      </Heading>
      {children}
    </section>
  );
}

/** A block of the card's own words: what to do, what came of it. */
function Tile({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl bg-elevated px-3.5 py-3 text-subhead whitespace-pre-wrap break-words select-text compact:text-body">
      {children}
    </p>
  );
}

/** Where the card stands and whether its Bot keeps going until done, as chips. */
function Standing({ card }: { card: CardView }) {
  const { t } = useTranslation();
  const chip = "h-6.5 bg-elevated px-2.5 text-caption compact:text-footnote";
  return (
    <>
      <StatusChip status={card.status} className={chip} />
      {card.goalMode ? (
        <span className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full", chip)}>
          <GoalIcon aria-hidden className="size-3.5" strokeWidth={2} />
          {t("board.goalMode")}
        </span>
      ) : null}
    </>
  );
}

/** What happened to the card, newest first, in the board's words. */
function History({ events, bots }: { events: CardEvent[]; bots: Bot[] }) {
  const { t } = useTranslation();
  const when = useWhen();
  const name = (id: string) => bots.find((bot) => bot.id === id)?.name ?? t("board.unknownBot");
  const line = (event: CardEvent) => {
    switch (event.kind) {
      case "assigned":
        return event.detail
          ? t("board.events.assigned", { bot: name(event.detail) })
          : t("board.card.takenOff");
      case "moved": {
        const column = event.detail as CardStatus | null;
        return t("board.events.moved", {
          column: column ? t(`board.columns.${column}`, { defaultValue: column }) : "",
        });
      }
      case "blocked":
        return event.detail
          ? t("board.events.blocked", { reason: event.detail })
          : t("board.events.blockedPlain");
      case "failed":
      case "gaveUp":
      case "waits":
        return event.detail
          ? t(`board.events.${event.kind}`, { reason: event.detail })
          : t(`board.events.${event.kind}Plain`);
      case "held":
        return t(`board.events.held.${(event.detail as CardHold | null) ?? "other"}`);
      case "scheduled":
        return event.until
          ? t("board.events.scheduledUntil", { time: when.ahead(event.until) })
          : t("board.events.scheduled");
      default:
        return t(`board.events.${event.kind}`);
    }
  };
  return (
    <ol>
      {[...events].reverse().map((event) => (
        <li key={event.id} data-kind={event.kind} className="flex items-baseline gap-3 py-1.25">
          <span aria-hidden className="size-1.5 shrink-0 -translate-y-0.5 rounded-full bg-ink-3" />
          <span className="min-w-0 flex-1 text-footnote text-pretty break-words compact:text-subhead">
            {line(event)}
          </span>
          <span className="shrink-0 text-caption text-ink-3 tabular-nums compact:text-footnote">
            {when.stamp(event.at)}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** The comments, oldest first, each by its Bot's face or the person's initials, and the box that adds one. */
function Comments({ card, bot, bots }: { card: CardView; bot: Bot | undefined; bots: Bot[] }) {
  const { t } = useTranslation();
  const when = useWhen();
  const hintId = useId();
  const fieldId = useId();
  const change = useCardChange(card.id);
  const [text, setText] = useState("");
  const send = useMutation(
    orpc.board.comment.mutationOptions({
      onSuccess: (next) => {
        change.settle(next);
        setText("");
      },
      onError: () => toast.error(t("board.card.commentFailed")),
    }),
  );
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!card.transferTo && text.trim()) send.mutate({ id: card.id, text: text.trim() });
  };
  return (
    <>
      {card.comments.length === 0 ? (
        card.historyIncomplete ? null : (
          <p className="mb-2.5 text-footnote text-ink-2 compact:text-subhead">
            {t("board.card.noComments")}
          </p>
        )
      ) : (
        <ul className="flex flex-col gap-2">
          {card.comments.map((comment) => {
            const by = bots.find((each) => each.id === comment.author);
            return (
              <li key={comment.id} className="flex items-start gap-2.5">
                {by ? (
                  <span className="flex shrink-0">
                    <BotFace botId={by.id} hue={hueForBot(by)} size={28} />
                  </span>
                ) : (
                  <PersonMark
                    name={comment.author}
                    picture={null}
                    className="size-7 bg-accent text-caption text-accent-ink"
                  />
                )}
                <div className="min-w-0 flex-1 rounded-xl rounded-ss-sm bg-elevated px-3 pt-2 pb-2.5">
                  <p className="flex items-baseline justify-between gap-2 text-caption compact:text-footnote">
                    <span className="min-w-0 truncate font-semibold">
                      {by?.name ?? comment.author}
                    </span>
                    <span className="shrink-0 text-ink-3 tabular-nums">
                      {when.stamp(comment.at)}
                    </span>
                  </p>
                  <p className="mt-0.5 text-footnote whitespace-pre-wrap break-words select-text compact:text-subhead">
                    {comment.text}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {card.transferTo ? null : (
        <form
          onSubmit={submit}
          className="mt-2.5 rounded-2xl field-surface ps-3.5 pe-2 pt-2.5 pb-2"
        >
          <label htmlFor={fieldId} className="sr-only">
            {t("board.card.commentLabel")}
          </label>
          <textarea
            id={fieldId}
            name="comment"
            value={text}
            rows={2}
            maxLength={4000}
            aria-describedby={hintId}
            placeholder={t("board.card.commentLabel")}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) submit(event);
            }}
            className="block w-full resize-none bg-transparent text-subhead text-ink outline-none field-sizing-content placeholder:text-ink-3 compact:text-body"
          />
          <div className="mt-1.5 flex items-center gap-2">
            <span
              id={hintId}
              className="min-w-0 flex-1 text-caption text-ink-3 compact:text-footnote"
            >
              {bot
                ? t("board.card.commentHint", { bot: bot.name })
                : t("board.card.commentHintNobody")}
            </span>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              data-action="send-comment"
              disabled={!text.trim()}
              busy={send.isPending}
            >
              {t("board.card.send")}
            </Button>
          </div>
        </form>
      )}
    </>
  );
}

/** Renames a card or changes what it asks for. */
function EditSheet({
  card,
  onOpenChange,
}: {
  card: CardView;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const formId = useId();
  const change = useCardChange(card.id);
  const [title, setTitle] = useState(card.title);
  const [body, setBody] = useState(card.body);
  const save = useMutation(
    orpc.board.edit.mutationOptions({
      onSuccess: (next) => {
        change.settle(next);
        toast.success(t("board.card.saved"));
        onOpenChange(false);
      },
      onError: change.failed,
    }),
  );
  return (
    <Sheet
      open
      onOpenChange={onOpenChange}
      title={t("board.card.editTitle")}
      footer={
        <Button
          variant="primary"
          size="lg"
          type="submit"
          form={formId}
          disabled={!title.trim()}
          busy={save.isPending}
        >
          {t("board.card.save")}
        </Button>
      }
    >
      <form
        id={formId}
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          if (title.trim()) save.mutate({ id: card.id, title: title.trim(), body: body.trim() });
        }}
      >
        <Field label={t("board.newCard.name")}>
          {({ id, describedBy }) => (
            <Input
              id={id}
              value={title}
              maxLength={200}
              aria-describedby={describedBy}
              onChange={(event) => setTitle(event.target.value)}
            />
          )}
        </Field>
        <Field label={t("board.newCard.details")}>
          {({ id, describedBy }) => (
            <Textarea
              id={id}
              value={body}
              rows={6}
              maxLength={10_000}
              aria-describedby={describedBy}
              onChange={(event) => setBody(event.target.value)}
              className="min-h-36"
            />
          )}
        </Field>
      </form>
    </Sheet>
  );
}

/**
 * Who does the card, where it moves, edit and archive, each answered by Hermes and undone from its
 * toast; an archived card comes back through the same moves.
 */
function Actions({ card, bots, place }: { card: CardView; bots: Bot[]; place: Place }) {
  const { t } = useTranslation();
  // A faint grey disc on the panel's white, a white one on the page's grey ground.
  const disc = place === "panel" ? "soft" : "raised";
  const change = useCardChange(card.id);
  const [editing, setEditing] = useState(false);
  const [blocking, setBlocking] = useState(false);
  const { move, pending } = useMoveCard();
  const assign = useMutation(
    orpc.board.assign.mutationOptions({
      retry: false,
      onError: async (error) => {
        if (errorCode(error) === "CARD_REFUSED") change.failed(error);
        else toast.error(t("board.card.assignmentUnconfirmed"));
        // A missing reply can leave the task between boards. Read its original ID again.
        await change.recheck();
      },
      onSuccess: async (next, input) => {
        if (next.id !== input.id || next.transferTo || next.botId !== input.botId) {
          toast.error(t("board.card.assignmentUnconfirmed"));
          await change.recheck();
          return;
        }
        change.settle(next);
        const given = bots.find((each) => each.id === next.botId);
        toast.success(
          next.botId
            ? t("board.card.given", { bot: given?.name ?? t("board.unknownBot") })
            : t("board.card.takenOff"),
        );
      },
    }),
  );
  const busy = pending || assign.isPending;
  const bot = bots.find((each) => each.id === card.botId);
  const name = bot?.name ?? (card.botId ? t("board.unknownBot") : t("board.onNobody"));
  const botOptions = useBotOptions(bots);

  const destination = card.transferTo;
  if (destination) {
    const target = bots.find((each) => each.id === destination);
    return (
      <Notice
        role="status"
        tone="warning"
        icon={<TriangleAlert strokeWidth={2.1} />}
        className="mt-4 gap-2.5 px-3.5 text-footnote compact:text-subhead"
        action={
          <Button
            variant="primary"
            size="sm"
            data-action="retry-assignment"
            busy={busy}
            onClick={() => assign.mutate({ id: card.id, botId: destination })}
          >
            {t("common.retry")}
          </Button>
        }
      >
        <p className="font-semibold">{t("board.card.transferPending")}</p>
        <p className="mt-0.5 break-words">
          {t("board.card.transferTo", { bot: target?.name ?? t("board.unknownBot") })}
        </p>
      </Notice>
    );
  }
  const giveTo = (botId: string) => {
    if (botId !== (card.botId ?? "")) assign.mutate({ id: card.id, botId: botId || null });
  };

  return (
    <div className="mt-3.5 flex flex-wrap items-center gap-2">
      <Select
        bare
        data-action="assign-card"
        aria-label={t("board.card.giveToNamed", { bot: name })}
        value={card.botId ?? ""}
        disabled={busy}
        options={[
          ...botOptions,
          ...(card.botId && !bot ? [{ value: card.botId, label: name }] : []),
          { value: "", label: t("board.newCard.nobody") },
        ]}
        display={() => (
          <>
            <CardFace bot={bot} size={28} status={card.status} />
            <span className="truncate">{name}</span>
            {bot?.section ? (
              <span className="truncate font-normal text-ink-3">{bot.section}</span>
            ) : null}
          </>
        )}
        onValueChange={giveTo}
        className={cn(PICK, "ps-1.5 pe-3")}
      />
      <span className="flex-1" />
      {cardMoves(card.status).length > 0 ? (
        <Menu>
          <MenuTrigger
            data-action="move-card"
            disabled={busy}
            className={cn(PICK, "ps-3.5 pe-2.5")}
          >
            {t("board.card.moveTo")}
            <ChevronDown aria-hidden className="size-4 shrink-0 text-ink-2" strokeWidth={2} />
          </MenuTrigger>
          <MenuContent align="end">
            <MoveItems
              status={card.status}
              archive={false}
              onPick={(to) => (to === "blocked" ? setBlocking(true) : move(card, to))}
            />
          </MenuContent>
        </Menu>
      ) : null}
      <IconButton
        variant={disc}
        data-action="edit-card"
        disabled={busy}
        onClick={() => setEditing(true)}
        label={t("board.card.edit")}
        className="compact:size-10 [&_svg]:size-4.5"
      >
        <PencilLine aria-hidden strokeWidth={1.8} />
      </IconButton>
      {card.status !== "archived" ? (
        <IconButton
          variant={disc}
          data-action="archive-card"
          disabled={busy}
          onClick={() => move(card, "archived")}
          label={t("board.card.archive")}
          className="compact:size-10 [&_svg]:size-4.5"
        >
          <Archive aria-hidden strokeWidth={1.8} />
        </IconButton>
      ) : null}
      {editing ? <EditSheet card={card} onOpenChange={(open) => setEditing(open)} /> : null}
      {blocking ? (
        <BlockSheet
          title={card.title}
          onOpenChange={(open) => setBlocking(open)}
          onBlock={(reason) => {
            setBlocking(false);
            move(card, "blocked", { reason });
          }}
        />
      ) : null}
    </div>
  );
}

/**
 * A card waiting on a person: what it waits for, and the answer that settles it. The answer goes on
 * the card as a comment in the person's name and the card goes back to work. A failed card shows
 * what it failed on and is tried again, with a note or without.
 */
function Waiting({
  card,
  waiting: { stuck, reason },
  bot,
}: {
  card: CardView;
  waiting: NonNullable<CardView["waiting"]>;
  bot: Bot | undefined;
}) {
  const { t } = useTranslation();
  const fieldId = useId();
  const [answering, setAnswering] = useState(false);
  const [text, setText] = useState("");
  const failed = stuck === "failed";
  const answer = useAnswerCard(card.id, bot);
  const value = text.trim();
  return (
    <Notice
      tone="warning"
      icon={<TriangleAlert strokeWidth={2.1} />}
      className="mt-4 gap-2.5 px-3.5 text-footnote compact:text-subhead"
      action={
        answering ? undefined : (
          <Button
            variant="primary"
            size="sm"
            data-action="reply-card"
            onClick={() => setAnswering(true)}
          >
            {t(failed ? "board.card.retry" : "board.card.reply")}
          </Button>
        )
      }
    >
      <p className="font-semibold">{t(`board.stuck.${stuck}`)}</p>
      {reason ? <p className="mt-0.5 break-words">{reason}</p> : null}
      {answering ? (
        <form
          className="mt-2.5 space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            if ((value || failed) && !answer.isPending)
              answer.mutate(value, {
                onSuccess: () => {
                  setAnswering(false);
                  setText("");
                },
              });
          }}
        >
          <label htmlFor={fieldId} className="sr-only">
            {t("board.card.answerLabel")}
          </label>
          <Textarea
            id={fieldId}
            name="card-answer"
            rows={2}
            maxLength={2000}
            value={text}
            autoFocus
            onChange={(event) => setText(event.target.value)}
            className="min-h-16 compact:min-h-16"
          />
          <div className="flex items-center gap-2">
            <span className="min-w-0 flex-1 text-caption text-ink-2 compact:text-footnote">
              {t(failed ? "board.card.retryHint" : "board.card.answerHint")}
            </span>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              data-action="answer-card"
              disabled={!value && !failed}
              busy={answer.isPending}
            >
              {t(failed ? "board.card.retry" : "board.card.send")}
            </Button>
          </div>
        </form>
      ) : null}
    </Notice>
  );
}

/**
 * The cards this one waits for or was split into, by relation, each with where it stands. What it
 * waits for is changed here; its parts are its Bot's.
 */
function Links({ card, place }: { card: CardView; place: Place }) {
  const { t } = useTranslation();
  const waits = useWaits(card);
  const relations = (["splitInto", "waitsOn"] as const).filter(
    (relation) =>
      card.links.some((link) => link.relation === relation) ||
      (relation === "waitsOn" && waits.editable),
  );
  return relations.map((relation) => {
    const links = card.links.filter((link) => link.relation === relation);
    const done = links.filter((link) => link.status === "done").length;
    const own = relation === "waitsOn";
    if (links.length === 0)
      return (
        <Block
          key={relation}
          id={`card-links-${relation}`}
          title={t("board.card.waitsOn")}
          place={place}
        >
          <p className="text-footnote text-ink-2 compact:text-subhead">{t("board.waits.none")}</p>
          <AddCardWait card={card} />
        </Block>
      );
    return (
      <Block
        key={relation}
        id={`card-links-${relation}`}
        title={`${t(`board.card.${relation}`)} · ${done}/${links.length}`}
        place={place}
      >
        <ul className="rounded-xl bg-elevated p-1">
          {links.map((link) => {
            const row = (
              <>
                <span className="flex w-4 shrink-0 justify-center">
                  <StatusMark status={cardStatusSchema.safeParse(link.status).data ?? "todo"} />
                </span>
                <span className="min-w-0 flex-1 truncate text-footnote compact:text-subhead">
                  {link.title}
                </span>
                <span className="shrink-0 text-caption text-ink-3 compact:text-footnote">
                  {t(`board.columns.${link.status}`, { defaultValue: link.status })}
                </span>
              </>
            );
            const look =
              "flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2.5 hover:bg-fill-1 compact:min-h-10";
            return (
              <li key={link.id} data-link={link.id} className="flex items-center">
                {own && waits.editable ? (
                  <IconButton
                    variant="quiet"
                    data-action="remove-wait"
                    disabled={waits.pending}
                    label={t("board.waits.remove", { title: link.title })}
                    onClick={() => waits.remove(link)}
                    className="order-last text-ink-3 hover:text-ink compact:size-10 [&_svg]:size-4"
                  >
                    <X aria-hidden strokeWidth={1.8} />
                  </IconButton>
                ) : null}
                {place === "panel" ? (
                  <Link
                    to="/board"
                    search={(prev) => ({ ...prev, card: link.id })}
                    replace
                    className={look}
                  >
                    {row}
                  </Link>
                ) : (
                  <Link to="/board/$cardId" params={{ cardId: link.id }} className={look}>
                    {row}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
        {own ? <AddCardWait card={card} /> : null}
      </Block>
    );
  });
}

/**
 * Everything on a card under its title: who does it and the moves, what it waits for, what to do,
 * what came of it, the cards it waits on or was split into, its comments and its history.
 */
function CardBody({ card, bots, place }: { card: CardView; bots: Bot[]; place: Place }) {
  const { t } = useTranslation();
  const bot = bots.find((each) => each.id === card.botId);
  const last = card.history.findLast(({ kind }) => kind !== "commented");
  return (
    <div>
      <Actions card={card} bots={bots} place={place} />
      {!card.transferTo && card.waiting ? (
        <Waiting card={card} waiting={card.waiting} bot={bot} />
      ) : null}
      {card.status === "ready" && !card.waiting && last?.kind === "held" ? (
        <Notice role="status" className="mt-4" icon={<Clock strokeWidth={2} />}>
          {t(`board.events.held.${(last.detail as CardHold | null) ?? "other"}`)}
        </Notice>
      ) : null}
      <Block title={t("board.card.what")} id="card-what" place={place}>
        <Tile>{card.body || t("board.card.noDetails")}</Tile>
      </Block>
      {card.result || card.summary ? (
        <Block
          title={card.result ? t("board.card.result") : t("board.card.summary")}
          id="card-result"
          place={place}
        >
          <Tile>{card.result ?? card.summary}</Tile>
        </Block>
      ) : null}
      <Block title={t("board.files.title")} id="card-files" place={place}>
        <CardFiles card={card} bots={bots} />
      </Block>
      {plannable(card) ? (
        <Block title={t("board.priority.label")} id="card-plan" place={place}>
          <Plan card={card} />
        </Block>
      ) : null}
      <Links card={card} place={place} />
      {card.historyIncomplete ? (
        <Notice
          role="status"
          tone="warning"
          className="mt-5"
          icon={<TriangleAlert strokeWidth={2} />}
        >
          {t("board.card.historyIncomplete")}
        </Notice>
      ) : null}
      <Block title={t("board.card.comments")} id="card-comments" place={place}>
        <Comments card={card} bot={bot} bots={bots} />
      </Block>
      {card.history.length > 0 ? (
        <Block title={t("board.card.history")} id="card-history" place={place}>
          <History events={card.history} bots={bots} />
        </Block>
      ) : null}
    </div>
  );
}

/** A card and the Bots, read for its page or its panel and kept live with the board. */
function useCard(id: string) {
  useBoardLive();
  const card = useQuery({
    ...orpc.board.card.queryOptions({ input: { id } }),
    meta: { ownErrorState: true },
    retry: (count, error) => errorCode(error) !== "NOT_FOUND" && count < 2,
  });
  const { bots } = useBoardBots();
  return { card, bots };
}

/** A card that could not be read: gone from the board, or out of reach for now. */
function Unread({ card, back }: { card: ReturnType<typeof useCard>["card"]; back: ReactNode }) {
  const { t } = useTranslation();
  return errorCode(card.error) === "NOT_FOUND" ? (
    <EmptyState id="card-gone" action={back}>
      {t("board.card.gone")}
    </EmptyState>
  ) : (
    <LoadError
      message={
        errorCode(card.error) === "SERVICE_UNAVAILABLE"
          ? t("board.card.unavailable")
          : t("board.card.loadError")
      }
      retry={t("common.retry")}
      onRetry={() => void card.refetch()}
    />
  );
}

/**
 * One task beside the wide board, a white panel at the island's end that stays in view as the board
 * scrolls: where it stands, its title and everything under it, with the card's own page a press away.
 */
export function CardPanel({ id, onClose }: { id: string; onClose: () => void }) {
  const { t } = useTranslation();
  const when = useWhen();
  const { card, bots } = useCard(id);
  const view = card.data;
  const time = view ? when.card(view) : null;
  return (
    <aside
      id={CARD_PANEL}
      aria-labelledby="card-title"
      className="sticky top-2 my-2 me-2 flex max-h-[calc(var(--ng-pane-h)-1rem)] w-100 flex-none flex-col overflow-hidden rounded-2xl scheme-panel bg-bg"
    >
      <div
        id="card-standing"
        className="island-top:title-bar flex items-center gap-2 ps-5 pe-3.5 pt-3.5 pb-1"
      >
        {view ? <Standing card={view} /> : null}
        <span className="flex-1" />
        <Link
          to="/board/$cardId"
          params={{ cardId: id }}
          aria-label={t("board.card.openPage")}
          title={t("board.card.openPage")}
          className={cn(
            iconButtonVariants({ variant: "quiet" }),
            "compact:size-10 [&_svg]:size-4.5",
          )}
        >
          <Maximize2 aria-hidden strokeWidth={1.8} />
        </Link>
        <IconButton
          variant="soft"
          label={t("board.card.close")}
          onClick={onClose}
          className="compact:size-10 [&_svg]:size-4.5"
        >
          <X aria-hidden strokeWidth={1.8} />
        </IconButton>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-2 pb-6">
        {card.isPending ? (
          <ListSkeleton label={t("common.loading")} rows={3} />
        ) : card.isError ? (
          <Unread
            card={card}
            back={
              <Button variant="accent" onClick={onClose}>
                {t("board.card.close")}
              </Button>
            }
          />
        ) : view ? (
          <>
            <h2 id="card-title" className="font-heading text-headline text-balance break-words">
              {view.title}
            </h2>
            {time ? (
              <p className="mt-1 text-caption text-ink-3 tabular-nums compact:text-footnote">
                {time}
              </p>
            ) : null}
            <CardBody card={view} bots={bots} place="panel" />
          </>
        ) : null}
      </div>
    </aside>
  );
}

/**
 * One task as its own page, where a phone opens a card and where the panel's full page leads: where
 * it stands, who is on it, what it asks for and everything under it. Hermes keeps every change in
 * the card's history; the page follows the board live.
 */
export function CardPage({ id }: { id: string }) {
  const { t } = useTranslation();
  const when = useWhen();
  const { card, bots } = useCard(id);
  const view = card.data;
  return (
    <Page
      title={view?.title ?? t("board.title")}
      intro={view ? when.card(view) : undefined}
      back={{ to: "/board" }}
    >
      {card.isPending ? (
        <ListSkeleton label={t("common.loading")} rows={3} />
      ) : card.isError ? (
        <Unread
          card={card}
          back={
            <Link to="/board" className={buttonVariants({ variant: "accent" })}>
              {t("board.card.back")}
            </Link>
          }
        />
      ) : view ? (
        <div>
          <div id="card-standing" className="flex flex-wrap items-center gap-2">
            <Standing card={view} />
          </div>
          <CardBody card={view} bots={bots} place="page" />
        </div>
      ) : null}
    </Page>
  );
}
