import type { AnswerView } from "@novogent/api/schemas/chat";
import type { DecisionView } from "@novogent/api/schemas/company";
import type { BlockedCard } from "@novogent/api/schemas/hub";
import {
  budgetStanding,
  COMPANY_SCOPE,
  dateFormat,
  limitReachedOn,
  platformName,
  startOfToday,
  type ShownRequest,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { FilterPills } from "@novogent/ui/components/filter-pills";
import { cn } from "@novogent/ui/lib/utils";
import { skipToken, useQuery } from "@tanstack/react-query";
import { Link, Navigate } from "@tanstack/react-router";
import { ChevronRight, CircleAlert, KanbanSquare } from "lucide-react";
import { useId, useState } from "react";

import { RequestCard, useRequestAnswer } from "@/components/access/request-card";
import { useBotOf } from "@/components/connections/bot-subpage";
import { BotFace } from "@/components/bot-face";
import { AskBody, askHeading, askLabel, Buttons, useTakeBack } from "@/components/chat/ask-card";
import { CardAnswer, useBlockedLine } from "@/components/company/blocked-card";
import { useMoney } from "@/components/company/budget";
import {
  DecisionDetail,
  DecisionFace,
  DecisionLoaded,
  DETAIL_CARD,
  DETAIL_HEADING,
  DetailPlate,
  PlateTitle,
  useDecision,
  useDecisionWords,
  WaitingDot,
} from "@/components/company/decisions";
import { PlatformBadge } from "@/components/messaging/glyph";
import { useMessagingWords } from "@/components/messaging/parts";
import { Page, Section } from "@/components/page";
import { useWaitingAsk, useWaitingEntries, type WaitingEntry } from "@/components/roster/waiting";
import { useRosterWords } from "@/components/roster/words";
import { useWide } from "@/components/shell/browser";
import { useShell } from "@/components/shell/shell-context";
import { EmptyState, ListSkeleton, LoadError, Notice } from "@/components/states";
import { SecurityUpdateNotice } from "@/components/update/security";
import { authClient } from "@/lib/auth-client";
import { useServerZone } from "@novogent/core/queries";
import { orpc } from "@/utils/orpc";

import { ASK_BUTTON, ASK_KINDS, type AskKind } from "./ask-card";
import { DECISION, useWaitItems, type Waits } from "./use-for-you";

type Filter = "all" | AskKind;

/** What the address opens: one of the list's items, or a decision answered today by its id. */
type Opened = Waits | { type: "decision"; key: string; id: string; view?: DecisionView };

/** What the person answered since midnight: a decision they settled or a Bot's ask. */
type Answered =
  | { kind: "decision"; view: DecisionView; at: number }
  | { kind: "ask"; answer: AnswerView; at: number };

type OnAnswered = ReturnType<typeof useWaitingEntries>["answered"];

/**
 * For you (the phone's second tab, and a rail page from 900 px): everything only the person can
 * settle, newest first under the count of what is still theirs, then what they answered today.
 * In the wide frame the list stands beside the open item and filters by what each asks (approval,
 * a question, permission); on a phone each item opens as a page of its own with Back to the list.
 * `open` names the open item: `decision:<id>`, `ask:<bot>:<ask>`, `card:<id>` or
 * `request:<bot>:<platform>:<id>`.
 * A warning follows while the company's spending nears its budget; when nothing waits the Bots
 * look back happy.
 */
export function ForYouScreen({ open }: { open?: string }) {
  const { t } = useTranslation();
  const wide = useWide();
  const { roster } = useShell();
  const { decisions, board, count, asks, items } = useWaitItems();
  const [filter, setFilter] = useState<Filter>("all");
  const busy = decisions.isPending || roster.status === "loading";

  // An ask answered here stays in the list as answered, so today's answers leave it out.
  const kept = new Set(asks.entries.flatMap((entry) => entry.done?.answer ?? []));
  const answered = useAnsweredToday(kept);

  const counts = Object.fromEntries(
    ASK_KINDS.map((kind) => [kind, items.filter((each) => each.open && each.kind === kind).length]),
  ) as Record<AskKind, number>;
  // A filter whose kind has gone shows everything again; a phone shows no filters at all.
  const shown: Filter = wide && filter !== "all" && counts[filter] > 0 ? filter : "all";
  const listed = shown === "all" ? items : items.filter((each) => each.kind === shown);

  const named: Opened | undefined = !open
    ? undefined
    : (items.find((each) => each.key === open) ??
      (open.startsWith(DECISION)
        ? {
            type: "decision",
            key: open,
            id: open.slice(DECISION.length),
            view: answered.flatMap((each) =>
              each.kind === "decision" && `${DECISION}${each.view.id}` === open ? [each.view] : [],
            )[0],
          }
        : undefined));
  const target = named ?? (wide ? (listed.find((each) => each.open) ?? listed[0]) : undefined);

  if (!wide && named) return <PhoneOpened item={named} onAnswered={asks.answered} />;

  const nothing = items.length === 0 && answered.length === 0;
  const filters =
    wide && items.length > 0 ? (
      <FilterPills
        label={t("roster.filter.label")}
        value={shown}
        onChange={setFilter}
        options={[
          {
            value: "all" as const,
            label: t("roster.filter.all"),
            count: items.filter((each) => each.open).length,
          },
          ...ASK_KINDS.filter((kind) => counts[kind] > 0).map((kind) => ({
            value: kind,
            label: t(`roster.tag.${kind}`),
            count: counts[kind],
          })),
        ]}
      />
    ) : undefined;

  return (
    <Page
      title={t("shell.forYou.title")}
      intro={count > 0 ? t("shell.forYou.count", { count }) : undefined}
      aside={filters}
      width="wide"
    >
      <div id="for-you" aria-busy={busy} className="flex flex-col gap-4">
        <SecurityUpdateNotice />
        {decisions.isError ? (
          <LoadError
            message={t("company.hub.waitingError")}
            onRetry={() => void decisions.refetch()}
          />
        ) : null}
        {board.data && !board.data.boardRead ? (
          <Notice role="status" id="for-you-board-unread">
            {t("company.hub.boardUnread")}
          </Notice>
        ) : null}
        {busy && items.length === 0 ? (
          <ListSkeleton rows={3} />
        ) : nothing ? (
          decisions.isError ? null : (
            <NothingWaits />
          )
        ) : wide ? (
          <div className="grid grid-cols-[minmax(16rem,2fr)_minmax(0,3fr)] items-start gap-4 min-[1240px]:grid-cols-[25.25rem_minmax(0,1fr)]">
            <div className="flex min-w-0 flex-col gap-3">
              <WideList items={listed} answered={answered} current={target?.key} />
              <BudgetWarning />
            </div>
            <div className="min-w-0">
              {target && !named ? (
                // The address names the item shown first, so it stays open once answered.
                <Navigate to="/waiting" search={{ open: target.key }} replace />
              ) : target ? (
                <OpenItem key={target.key} item={target} titled onAnswered={asks.answered} />
              ) : (
                <NothingWaits card />
              )}
            </div>
          </div>
        ) : (
          <PhoneList items={items} answered={answered} />
        )}
        {nothing || !wide ? <BudgetWarning /> : null}
      </div>
    </Page>
  );
}

/**
 * The list beside the open item: one card, what waits first (with what was answered here in its
 * place), then what the person answered today.
 */
function WideList({
  items,
  answered,
  current,
}: {
  items: Waits[];
  answered: Answered[];
  current: string | undefined;
}) {
  const { t } = useTranslation();
  const groups = [
    {
      key: "waiting",
      title: t("shell.forYou.waiting"),
      aside: items.filter((each) => each.open).length,
      rows: items.map((item) => (
        <WaitRow key={item.key} item={item} current={item.key === current} wide />
      )),
    },
    ...(answered.length > 0
      ? [
          {
            key: "answered",
            title: t("shell.forYou.answered.title"),
            aside: answered.length,
            rows: answered.map((each) => (
              <AnsweredRow key={answeredKey(each)} each={each} current={current} wide />
            )),
          },
        ]
      : []),
  ];
  return (
    <section aria-label={t("shell.forYou.title")} className="card px-1.5 pt-0.5 pb-1.5">
      {groups.map((group, index) => (
        <div key={group.key} className={index > 0 ? "mt-1" : undefined}>
          <h2 className="flex h-8 items-baseline justify-between gap-3 px-3 pt-2 text-footnote font-medium text-ink-3">
            <span className="truncate">{group.title}</span>
            <span className="shrink-0 tabular-nums">{group.aside}</span>
          </h2>
          {group.rows.length === 0 ? (
            <p className="px-3 pt-1 pb-3 text-footnote text-pretty text-ink-2 compact:text-subhead">
              {t("shell.forYou.waitingNone")}
            </p>
          ) : (
            <ul
              id={group.key === "answered" ? "for-you-answered" : undefined}
              className="flex flex-col gap-0.5"
            >
              {group.rows}
            </ul>
          )}
        </div>
      ))}
    </section>
  );
}

/**
 * The phone's list under the large title: what waits in one card, or the Bots looking back happy
 * when nothing does, then what the person answered today in another.
 */
function PhoneList({ items, answered }: { items: Waits[]; answered: Answered[] }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-4.5">
      {items.length === 0 ? (
        <NothingWaits />
      ) : (
        <Section title={t("shell.forYou.waiting")} aside={items.filter((each) => each.open).length}>
          <ul className="card py-1">
            {items.map((item) => (
              <WaitRow key={item.key} item={item} current={false} wide={false} />
            ))}
          </ul>
        </Section>
      )}
      {answered.length > 0 ? (
        <Section title={t("shell.forYou.answered.title")} aside={answered.length}>
          <ul id="for-you-answered" className="card py-1">
            {answered.map((each) => (
              <AnsweredRow key={answeredKey(each)} each={each} current={undefined} wide={false} />
            ))}
          </ul>
        </Section>
      ) : null}
    </div>
  );
}

const answeredKey = (each: Answered) =>
  each.kind === "decision" ? `${DECISION}${each.view.id}` : `answer:${each.answer.id}`;

/** A list row by density: 54 px and lit while open beside the list, 68 px with rules on a phone. */
const ROW = {
  wide: {
    item: "",
    link: "flex h-13.5 items-center gap-3 rounded-xl px-3 transition-colors hover:bg-fill-1 focus-visible:-outline-offset-2 data-current:bg-fill-1",
    face: 36,
    title: "text-subhead compact:text-title",
    line: "text-footnote text-ink-2 compact:text-subhead",
  },
  phone: {
    item: "flex min-h-17 items-center gap-3 ps-3.5 pe-2.5 not-first:separator-t [--ng-separator-end:0.875rem] [--ng-separator-start:4.125rem]",
    link: "flex min-w-0 flex-1 items-center gap-3 self-stretch rounded-xl focus-visible:-outline-offset-2",
    face: 40,
    title: "text-subhead",
    line: "text-footnote text-ink-2",
  },
} as const;

/**
 * One item waiting for the person: its face with the waiting dot while it is still theirs, its
 * title, and a line with who brought it, what it asks and when; it opens the item.
 */
function WaitRow({ item, current, wide }: { item: Waits; current: boolean; wide: boolean }) {
  const words = useWaitWords();
  const row = wide ? ROW.wide : ROW.phone;
  const { title, amount, line } = words(item);
  return (
    <li data-waits={item.kind} data-open={item.open || undefined} className={row.item}>
      <Link
        to="/waiting"
        search={{ open: item.key }}
        replace={wide}
        aria-current={current ? "true" : undefined}
        data-current={current || undefined}
        className={row.link}
      >
        <WaitFace item={item} size={row.face} />
        <RowText title={title} amount={amount} line={line} wide={wide} />
      </Link>
      {wide ? null : <RowChevron />}
    </li>
  );
}

/**
 * One answer the person gave today: a decision opens beside the list (or as its page); a Bot's
 * ask is a line with Undo while the answer allows it.
 */
function AnsweredRow({
  each,
  current,
  wide,
}: {
  each: Answered;
  current: string | undefined;
  wide: boolean;
}) {
  const { t, i18n } = useTranslation();
  const words = useDecisionWords();
  const takeBack = useTakeBack();
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  const row = wide ? ROW.wide : ROW.phone;
  const clock = dateFormat(i18n.resolvedLanguage ?? i18n.language, {
    timeStyle: "short",
  }).format(each.at);
  if (each.kind === "decision") {
    const { view } = each;
    const key = `${DECISION}${view.id}`;
    const did =
      view.kind === "review"
        ? view.review?.every((item) => item.verdict === "approve")
          ? t("shell.forYou.answered.approved")
          : t("shell.forYou.answered.reviewed")
        : t("shell.forYou.answered.answered");
    return (
      <li className={row.item}>
        <Link
          to="/waiting"
          search={{ open: key }}
          replace={wide}
          aria-current={current === key ? "true" : undefined}
          data-current={current === key || undefined}
          className={row.link}
        >
          <DecisionFace view={view} size={row.face} />
          <RowText
            title={words.title(view)}
            amount={words.amount(view)}
            line={[view.bot ? words.botName(view.bot) : null, did, clock]
              .filter(Boolean)
              .join(" · ")}
            wide={wide}
          />
        </Link>
        {wide ? null : <RowChevron />}
      </li>
    );
  }
  const { answer } = each;
  const did = answer.undone
    ? t("asks.done.back")
    : answer.choice
      ? t(`asks.receipt.${answer.choice}`)
      : t("shell.forYou.answered.answered");
  const bot = bots.data?.find((candidate) => candidate.id === answer.botId);
  return (
    <li
      data-answer={answer.id}
      className={wide ? "flex h-13.5 items-center gap-3 rounded-xl ps-3 pe-2" : row.item}
    >
      <BotFace
        botId={answer.botId}
        hue={hueForBot(bot ?? { id: answer.botId })}
        size={row.face}
        state="idle"
      />
      <RowText
        title={
          answer.asked ?? t(`roster.tag.${answer.kind === "value" ? "permission" : answer.kind}`)
        }
        line={[bot?.name ?? answer.botId, did, clock].join(" · ")}
        wide={wide}
      />
      {answer.undo ? (
        <Button
          size="sm"
          data-action="take-back"
          busy={takeBack.isPending && takeBack.variables === answer.id}
          disabled={takeBack.isPending}
          onClick={() => takeBack.mutate(answer.id)}
          className={ASK_BUTTON}
        >
          {t("asks.done.undo")}
        </Button>
      ) : null}
    </li>
  );
}

function RowText({
  title,
  amount,
  line,
  wide,
}: {
  title: string;
  amount?: string | null;
  line: string;
  wide: boolean;
}) {
  const row = wide ? ROW.wide : ROW.phone;
  return (
    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
      <span className="flex items-baseline gap-2 font-heading font-medium">
        <span className={cn("min-w-0 flex-1 truncate", row.title)}>{title}</span>
        {amount ? (
          <span data-amount className={cn("flex-none tabular-nums", row.title)}>
            {amount}
          </span>
        ) : null}
      </span>
      <span className={cn("truncate", row.line)}>{line}</span>
    </span>
  );
}

function RowChevron() {
  return <ChevronRight aria-hidden className="size-4.5 shrink-0 text-ink-3" strokeWidth={2} />;
}

/**
 * A waiting item's face: the decision's, or the asking Bot's with the platform's badge for a
 * person asking to message it, and the waiting dot while the item is still the person's.
 */
function WaitFace({ item, size }: { item: Waits; size: 36 | 40 }) {
  const botId =
    item.type === "ask"
      ? item.entry.card.bot.id
      : item.type === "request"
        ? item.request.botId
        : item.type === "card"
          ? (item.card.botId ?? "")
          : "";
  const bot = useBotOf(botId);
  if (item.type === "decision")
    return <DecisionFace view={item.view} size={size} waiting={item.open} />;
  return (
    <span className={cn("relative shrink-0", size === 40 ? "size-10" : "size-9")}>
      {botId ? (
        <BotFace
          botId={botId}
          hue={item.type === "ask" ? hueForBot(item.entry.card.bot) : bot.hue}
          size={size}
          state={item.open ? "waiting" : "done"}
        />
      ) : (
        <span
          aria-hidden
          className="grid size-full place-items-center rounded-full bg-fill-1 text-ink-2 [&_svg]:size-4.5"
        >
          <KanbanSquare />
        </span>
      )}
      {item.type === "request" ? (
        <span className="absolute -start-1 -bottom-0.5">
          <PlatformBadge platform={item.request.platform} size={size === 40 ? 16 : 15} />
        </span>
      ) : null}
      {item.open ? <WaitingDot large={size === 40} /> : null}
    </span>
  );
}

/**
 * A waiting item's words for its row: the title, a decision's amount, and the line with who
 * brought it, what it asks (approval, a question, permission) and when it is due or came; once
 * answered here, what the person did.
 */
function useWaitWords() {
  const { t } = useTranslation();
  const decision = useDecisionWords();
  const time = useRosterWords().time;
  const messaging = useMessagingWords();
  const blockedLine = useBlockedLine();
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  const parts = (...items: (string | null)[]) => items.filter(Boolean).join(" · ");
  return (item: Waits): { title: string; amount?: string | null; line: string } => {
    const kind = t(`roster.tag.${item.kind}`);
    if (item.type === "decision")
      return {
        title: decision.title(item.view),
        amount: decision.amount(item.view),
        line: parts(
          item.view.bot ? decision.botName(item.view.bot) : null,
          kind,
          decision.due(item.view),
        ),
      };
    if (item.type === "ask") {
      const { card } = item.entry;
      return {
        title: askHeading(card.ask, card.bot.name, t),
        line: item.open
          ? parts(card.bot.name, kind, item.at ? time(item.at, Date.now()) : null)
          : parts(card.bot.name, t("shell.forYou.answered.answered")),
      };
    }
    if (item.type === "card")
      return {
        title: item.card.title,
        line: blockedLine(
          item.card,
          bots.data?.find((bot) => bot.id === item.card.botId),
        ),
      };
    const { request } = item;
    const name = bots.data?.find((bot) => bot.id === request.botId)?.name ?? request.botId;
    return {
      title: t("shell.forYou.request.title", { person: messaging.person(request), name }),
      line: item.open
        ? parts(platformName(request.platform), kind, time(request.at, Date.now()))
        : parts(platformName(request.platform), t("messaging.request.youAllowed")),
    };
  };
}

/**
 * The open item: a decision as the Decisions page draws it, a Bot's ask, a blocked card or a
 * person's request under the ink plate with its answers. `titled` leaves the title to the page on
 * a phone.
 */
function OpenItem({
  item,
  titled,
  onAnswered,
}: {
  item: Opened;
  titled: boolean;
  onAnswered: OnAnswered;
}) {
  if (item.type === "decision")
    return (
      <OpenDecision id={"id" in item ? item.id : item.view.id} view={item.view} titled={titled} />
    );
  if (item.type === "ask")
    return <OpenAsk entry={item.entry} titled={titled} onAnswered={onAnswered} />;
  if (item.type === "card") return <OpenCard card={item.card} titled={titled} />;
  return <OpenRequest request={item.request} titled={titled} />;
}

/**
 * A card a Bot blocked on a person, under the plate: the Bot, what kind of help it needs and since
 * when, the way to its page on the board, then what it needs in the Bot's words and the answer.
 */
function OpenCard({ card, titled }: { card: BlockedCard; titled: boolean }) {
  const { t } = useTranslation();
  const time = useRosterWords().time;
  const bot = useBotOf(card.botId ?? "");
  const known = card.botId ? { name: bot.name } : undefined;
  return (
    <article
      aria-label={card.title}
      id={`for-you-card-${card.id}`}
      data-kind={card.kind}
      className={DETAIL_CARD}
    >
      <DetailPlate
        face={
          card.botId ? (
            <BotFace botId={card.botId} hue={bot.hue} size={32} state="waiting" />
          ) : (
            <span
              aria-hidden
              className="grid size-8 place-items-center rounded-full bg-fill-1 text-ink-2 [&_svg]:size-4"
            >
              <KanbanSquare />
            </span>
          )
        }
        by={known?.name ?? t("company.hub.card.nobody")}
        meta={[
          t(`company.hub.card.kind.${card.kind}`),
          card.since === null ? null : time(card.since, Date.now()),
        ]
          .filter(Boolean)
          .join(" · ")}
        pill={t("botState.waiting")}
        waiting
        chat={null}
      >
        {titled ? <PlateTitle>{card.title}</PlateTitle> : null}
      </DetailPlate>
      <div className="px-3 pb-1">
        <CardAnswer card={card} bot={known} />
        <Link
          to="/board/$cardId"
          params={{ cardId: card.id }}
          className={cn(buttonVariants({ variant: "accent", size: "sm" }), "-ms-3 mt-2")}
        >
          {t("shell.forYou.card.open")}
        </Link>
      </div>
    </article>
  );
}

function OpenDecision({
  id,
  view,
  titled,
}: {
  id: string;
  view: DecisionView | undefined;
  titled: boolean;
}) {
  const decision = useDecision(id, view);
  return (
    <DecisionLoaded decision={decision}>
      {(loaded) => <DecisionDetail view={loaded} titled={titled} />}
    </DecisionLoaded>
  );
}

/**
 * A Bot's ask under the plate: the Bot, where it sits and when it asked, the way to its chat and
 * what it asks, then the ask's own answers. Once answered here it closes to the answered card,
 * with Undo while the answer allows.
 */
function OpenAsk({
  entry,
  titled,
  onAnswered,
}: {
  entry: WaitingEntry;
  titled: boolean;
  onAnswered: OnAnswered;
}) {
  const { t } = useTranslation();
  const { card } = entry;
  const { asker, respond, answered } = useWaitingAsk(entry, onAnswered);
  if (answered) return answered;
  return (
    <article
      aria-label={askLabel(card.ask, card.bot.name, t)}
      data-waiting={card.bot.id}
      data-ask={card.ask.kind}
      className={DETAIL_CARD}
    >
      <DetailPlate
        face={<BotFace botId={card.bot.id} hue={asker.hue} size={32} state="waiting" />}
        by={card.bot.name}
        meta={asker.meta}
        pill={t("botState.waiting")}
        waiting
        chat={card.bot.id}
      >
        {titled ? <PlateTitle>{askHeading(card.ask, card.bot.name, t)}</PlateTitle> : null}
      </DetailPlate>
      <div className="px-3">
        <AskBody ask={card.ask} botName={card.bot.name} onRespond={respond} />
      </div>
    </article>
  );
}

/**
 * A person asking to message a Bot, under the plate: who asks, on what and when, what Allow and
 * Not now do, and the two answers. Once allowed it closes to the receipt with Undo.
 */
function OpenRequest({ request, titled }: { request: ShownRequest; titled: boolean }) {
  const { t } = useTranslation();
  const { access } = useShell();
  const time = useRosterWords().time;
  const headingId = useId();
  const { bot, person, values, busy, allow } = useRequestAnswer(request, access);
  if (request.allowed) return <RequestCard request={request} access={access} density="roomy" />;
  return (
    <article
      data-request={request.requestId}
      aria-label={t("messaging.request.label", values)}
      className={DETAIL_CARD}
    >
      <DetailPlate
        face={
          <span className="relative block shrink-0">
            <BotFace botId={request.botId} hue={bot.hue} size={32} state="waiting" />
            <span className="absolute -start-1 -bottom-0.5">
              <PlatformBadge platform={request.platform} size={15} />
            </span>
          </span>
        }
        by={person}
        meta={[values.platform, time(request.at, Date.now())].join(" · ")}
        pill={t("botState.waiting")}
        waiting
        chat={null}
      >
        {titled ? <PlateTitle>{t("messaging.request.wants", values)}</PlateTitle> : null}
      </DetailPlate>
      <section aria-labelledby={headingId} className="px-3">
        <h3 id={headingId} className={DETAIL_HEADING}>
          {t("shell.forYou.request.ifAllowed")}
        </h3>
        <p className="mt-1.5 max-w-155 text-subhead text-pretty break-words compact:text-title">
          {t("shell.forYou.request.body", values)}
        </p>
        <p className="mt-1.5 max-w-155 text-footnote text-pretty break-words text-ink-2">
          {t("messaging.request.effect", values)}
        </p>
        <Buttons>
          <Button data-not-now onClick={() => access.notNow(request)} className={ASK_BUTTON}>
            {t("messaging.request.notNow")}
          </Button>
          <Button
            variant="primary"
            data-allow
            busy={busy}
            onClick={() => void allow()}
            className={ASK_BUTTON}
          >
            {t("messaging.request.allow")}
          </Button>
        </Buttons>
      </section>
    </article>
  );
}

/** The open item as a page of its own on a phone, its title on the page and Back to the list. */
function PhoneOpened({ item, onAnswered }: { item: Opened; onAnswered: OnAnswered }) {
  if (item.type === "decision")
    return <PhoneDecision id={"id" in item ? item.id : item.view.id} view={item.view} />;
  return <PhoneWait item={item} onAnswered={onAnswered} />;
}

function PhoneDecision({ id, view }: { id: string; view: DecisionView | undefined }) {
  const { t } = useTranslation();
  const words = useDecisionWords();
  const decision = useDecision(id, view);
  return (
    <Page
      title={decision.data ? words.title(decision.data) : t("company.decisions.detailTitle")}
      back={{ to: "/waiting" }}
    >
      <DecisionLoaded decision={decision}>
        {(loaded) => <DecisionDetail view={loaded} titled={false} />}
      </DecisionLoaded>
    </Page>
  );
}

function PhoneWait({
  item,
  onAnswered,
}: {
  item: Extract<Waits, { type: "ask" | "card" | "request" }>;
  onAnswered: OnAnswered;
}) {
  const { t } = useTranslation();
  const messaging = useMessagingWords();
  const bot = useBotOf(item.type === "request" ? item.request.botId : "");
  const title =
    item.type === "ask"
      ? askHeading(item.entry.card.ask, item.entry.card.bot.name, t)
      : item.type === "card"
        ? item.card.title
        : t("shell.forYou.request.title", {
            person: messaging.person(item.request),
            name: bot.name,
          });
  return (
    <Page title={title} back={{ to: "/waiting" }}>
      <OpenItem item={item} titled={false} onAnswered={onAnswered} />
    </Page>
  );
}

/**
 * What the person answered since midnight, newest first: the decisions they settled and their
 * answers to Bots' asks, leaving out the asks answered on this page (`kept`), which stay in the
 * list above as answered.
 */
function useAnsweredToday(kept: ReadonlySet<string>): Answered[] {
  const me = authClient.useSession().data?.user.id;
  const midnight = startOfToday(Date.now());
  const settled = useQuery({
    ...orpc.company.decisions.queryOptions({
      input: me ? { settledSince: midnight, settledBy: me, limit: 100 } : skipToken,
    }),
    meta: { ownErrorState: true },
  });
  const answers = useQuery({
    ...orpc.bots.answers.queryOptions({ input: { since: midnight } }),
    meta: { ownErrorState: true },
  });
  if (!me) return [];
  return [
    ...(settled.data?.decisions ?? []).map((view): Answered => ({
      kind: "decision",
      view,
      at: view.settledAt ?? view.createdAt,
    })),
    ...(answers.data?.answers ?? [])
      .filter((answer) => !kept.has(answer.id))
      .map((answer): Answered => ({ kind: "ask", answer, at: answer.at })),
  ].sort((a, b) => b.at - a.at);
}

/** Nothing waits: three of the Bots, happy, and what will show here; a card beside the list. */
function NothingWaits({ card = false }: { card?: boolean }) {
  const { t } = useTranslation();
  const { roster } = useShell();
  const faces = roster.rows.slice(0, 3);
  return (
    <EmptyState
      id="for-you-empty"
      quiet={!card}
      title={t("shell.forYou.emptyTitle")}
      art={
        faces.length > 0 ? (
          <span aria-hidden className="flex items-end">
            {faces.map((row, index) => {
              const middle = faces.length === 3 ? index === 1 : index === 0;
              return (
                <span
                  key={row.id}
                  className={
                    middle ? "relative z-10" : index === 0 ? "-me-2 -rotate-8" : "-ms-2 rotate-8"
                  }
                >
                  <BotFace
                    botId={row.id}
                    hue={hueForBot(row.bot)}
                    size={middle ? 64 : 52}
                    state="done"
                  />
                </span>
              );
            })}
          </span>
        ) : null
      }
    >
      {t("shell.forYou.emptyBody")}
    </EmptyState>
  );
}

/**
 * The company's budget past its warning share, and the day it runs out at this month's rate so
 * far; nothing while it is under that share, has no budget, or is already stopped at the limit.
 */
function BudgetWarning() {
  const { t, i18n } = useTranslation();
  const money = useMoney();
  const budget = useQuery({ ...orpc.budget.state.queryOptions(), meta: { ownErrorState: true } });
  // The month and the day it runs out are the server's, which counts the spend.
  const zone = useServerZone();
  if (!budget.data) return null;
  const standing = budgetStanding(budget.data, COMPANY_SCOPE);
  if (standing.level !== "near" || !standing.rule) return null;
  const reached = limitReachedOn({
    spentCents: standing.spentCents,
    limitCents: standing.rule.limitCents,
    month: budget.data.month,
    now: Date.now(),
    zone,
  });
  const values = { spent: money(standing.spentCents), limit: money(standing.rule.limitCents) };
  const line = reached
    ? t("shell.forYou.budget.reachedOn", {
        ...values,
        date: dateFormat(i18n.resolvedLanguage ?? i18n.language, {
          day: "numeric",
          month: "long",
          timeZone: zone,
        }).format(reached),
      })
    : t("shell.forYou.budget.lasts", values);
  return (
    <Notice id="for-you-budget" tone="warning" icon={<CircleAlert />}>
      <p className="font-medium">{t("shell.forYou.budget.title")}</p>
      <p className="mt-0.5 text-ink-2">{line}</p>
      <Link
        to="/company/budget"
        className={cn(buttonVariants({ variant: "accent", size: "sm" }), "-ms-3 mt-2")}
      >
        {budget.data.canEdit ? t("shell.forYou.budget.change") : t("shell.forYou.budget.see")}
      </Link>
    </Notice>
  );
}
