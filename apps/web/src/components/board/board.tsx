import type { Bot } from "@novogent/api/schemas/bots";
import type { BoardCard, BoardColumn } from "@novogent/api/schemas/board";
import { boardSize, findIn, type CardMove } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button, IconButton, iconButtonVariants, MainAction } from "@novogent/ui/components/button";
import { FilterPills } from "@novogent/ui/components/filter-pills";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Ellipsis, Plus, TriangleAlert } from "lucide-react";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";

import { BotFace } from "@/components/bot-face";
import { Page } from "@/components/page";
import { useWide } from "@/components/shell/browser";
import { Menu, MenuContent, MenuTrigger } from "@/components/shell/menu";
import { EmptyState, ListSkeleton, LoadError, Notice } from "@/components/states";
import { orpc } from "@/utils/orpc";

import { CARD_PANEL, CardPanel } from "./card-page";
import { BoardDrag, useCardDrag, useColumnDrop } from "./drag";
import { useBoardBots, useBoardLive } from "./live";
import { BlockSheet, MoveItems, useMoveCard } from "./moves";
import { NewCardSheet } from "./new-card";
import {
  CardFace,
  CommentCount,
  GoalNote,
  PriorityMark,
  PartsBar,
  StatusChip,
  StatusMark,
  useWhen,
} from "./parts";
import { useCardSearch } from "./search";
import { useWorkTitle } from "./work-switch";

/** What the board's address keeps, so Back and a shared link find the same view. */
export interface BoardSearch {
  /** The card open beside the board in the wide frame. */
  card?: string;
  /** The Bot whose cards the wide board shows. */
  bot?: string;
  /** The column a phone shows. */
  column?: BoardColumn;
}

/** What a pick or a drop does: waiting on a person asks for the reason first. */
type Pick = (card: BoardCard, to: CardMove) => void;

/** What a card shows besides itself: its Bot and, while it waits on a person, what for. */
interface Around {
  bots: ReadonlyMap<string, Bot>;
  reasons: ReadonlyMap<string, string>;
}

type Column = { status: BoardColumn; cards: BoardCard[] };

/** A transfer stays findable under its intended Bot until the assignment is confirmed. */
const targetOf = (card: BoardCard) => card.transferTo ?? card.botId;

/** The columns with only the cards whose title, summary, Bot or reason holds the searched words. */
function matching(columns: Column[], searched: string, around: Around): Column[] {
  if (!searched) return columns;
  const holds = (card: BoardCard) =>
    findIn(
      [
        card.title,
        card.summary,
        around.bots.get(targetOf(card) ?? "")?.name,
        around.reasons.get(card.id),
      ]
        .filter(Boolean)
        .join("\n"),
      searched,
    ).length > 0;
  return columns.map((column) => ({ ...column, cards: column.cards.filter(holds) }));
}

/** A column's drop state while a card is dragged, for its look and for tests. */
function dropState(drop: { dragging: boolean; takes: boolean; over: boolean }) {
  if (!drop.dragging) return undefined;
  return drop.over ? "over" : drop.takes ? "takes" : "refuses";
}

/** What a card waits for, in a warning box; `size` sets the wide card's or the phone card's. */
function Reason({ text, size }: { text: string; size: "wide" | "phone" }) {
  return size === "wide" ? (
    <span className="mt-2 flex items-start gap-1.75 rounded-lg bg-warning-soft px-2.25 py-1.75 text-caption break-words compact:text-footnote">
      <span aria-hidden className="mt-1.25 size-1.5 shrink-0 rounded-full bg-warning" />
      <span className="min-w-0">{text}</span>
    </span>
  ) : (
    <span className="mt-2.5 flex items-start gap-2 rounded-lg bg-warning-soft px-2.75 py-2.25 text-footnote break-words">
      <TriangleAlert aria-hidden className="mt-px size-4 shrink-0 text-warning" strokeWidth={2.1} />
      <span className="min-w-0">{text}</span>
    </span>
  );
}

/** What a card shows besides its title: its Bot, why it is blocked and when it last moved. */
function useCardFacts(card: BoardCard, around: Around) {
  const { t } = useTranslation();
  const when = useWhen();
  const target = targetOf(card);
  const bot = target ? around.bots.get(target) : undefined;
  return {
    bot,
    name: bot?.name ?? (target ? t("board.unknownBot") : t("board.onNobody")),
    reason: card.transferTo ? t("board.card.transferPending") : around.reasons.get(card.id),
    time: when.card(card),
  };
}

/** A card's place in its list: held, it drags onto another column (or a column's pill) and floats. */
function CardItem({
  card,
  className,
  children,
}: {
  card: BoardCard;
  className: string;
  children: ReactNode;
}) {
  const drag = useCardDrag(card);
  return (
    <li
      ref={drag.ref}
      onClickCapture={drag.onClickCapture}
      className={cn(
        className,
        "select-none [-webkit-touch-callout:none]",
        drag.isDragging && "shadow-float",
      )}
    >
      {children}
    </li>
  );
}

/**
 * A card in a column of the wide board: its Bot, its title and what to know at a glance. It opens
 * the card beside the board, drags to another column, and its menu (shown on hover and focus, always
 * for a finger) moves it from the keyboard.
 */
function WideCard({
  card,
  around,
  selected,
  onPick,
}: {
  card: BoardCard;
  around: Around;
  selected: boolean;
  onPick: Pick;
}) {
  const { t } = useTranslation();
  const [menu, setMenu] = useState(false);
  const { bot, name, reason, time } = useCardFacts(card, around);
  return (
    <CardItem card={card} className="group/card relative rounded-xl">
      <Link
        to="/board"
        search={(prev) => ({ ...prev, card: selected ? undefined : card.id })}
        replace
        id={`card-${card.id}`}
        data-status={card.status}
        draggable={false}
        aria-expanded={selected}
        aria-controls={selected ? CARD_PANEL : undefined}
        className={cn(
          "pressable block rounded-xl bg-elevated px-3 pt-2.75 pb-2.5 transition-shadow duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring",
          selected ? "ring-2 ring-ink" : "hover:ring-[1.5px] hover:ring-line",
        )}
      >
        <span className="flex items-center gap-1.75 pe-6.5">
          <CardFace bot={bot} size={22} status={card.status} />
          <span className="min-w-0 flex-1 truncate text-footnote text-ink-2 compact:text-subhead">
            {name}
          </span>
          {card.status === "blocked" || (reason && !card.transferTo) ? (
            <TriangleAlert
              role="img"
              aria-label={t("board.columns.blocked")}
              className="size-4 shrink-0 text-warning"
              strokeWidth={2.1}
            />
          ) : null}
        </span>
        <span className="mt-1.75 line-clamp-2 block text-subhead font-medium text-pretty break-words compact:text-body">
          {card.title}
        </span>
        {reason ? (
          <Reason text={reason} size="wide" />
        ) : card.summary && card.status !== "todo" ? (
          <span className="mt-0.75 line-clamp-2 block text-footnote text-pretty break-words text-ink-2 compact:text-subhead">
            {card.summary}
          </span>
        ) : null}
        {card.progress ? (
          <span className="mt-2.5 flex items-center gap-2">
            <PartsBar done={card.progress.done} total={card.progress.total} />
            <span className="shrink-0 text-caption text-ink-2 tabular-nums compact:text-footnote">
              {t("board.parts", card.progress)}
            </span>
          </span>
        ) : null}
        <span className="mt-2.25 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-caption text-ink-3 compact:text-footnote">
          <PriorityMark card={card} />
          {card.goalMode ? <GoalNote /> : null}
          {card.commentCount > 0 ? <CommentCount count={card.commentCount} /> : null}
          {time ? <span className="tabular-nums">{time}</span> : null}
        </span>
      </Link>
      {card.transferTo ? null : (
        <Menu open={menu} onOpenChange={setMenu}>
          <MenuTrigger
            data-card-menu={card.id}
            aria-label={t("board.cardMenu", { title: card.title })}
            title={t("board.cardMenu", { title: card.title })}
            className={cn(
              iconButtonVariants({ size: "sm" }),
              "absolute end-1.5 top-1.5",
              "opacity-0 transition-opacity duration-150 group-hover/card:opacity-100 group-focus-within/card:opacity-100 focus-visible:opacity-100 data-popup-open:opacity-100 pointer-coarse:opacity-100",
            )}
          >
            <Ellipsis aria-hidden strokeWidth={2.4} />
          </MenuTrigger>
          <MenuContent align="end">
            <MoveItems status={card.status} onPick={(to) => onPick(card, to)} />
          </MenuContent>
        </Menu>
      )}
    </CardItem>
  );
}

/**
 * One column of the wide board: its mark, name and count, then its cards; an empty one folds to a
 * slim strip with its name on its side. The board takes the frame's whole width, and the columns
 * with cards share it, at least 228 px each, scrolling sideways once they no longer fit. While a
 * card is dragged, a column Hermes would take it in is outlined and lights up under it; the
 * others keep their look, text contrast too.
 */
function Lane({
  column,
  around,
  selected,
  onPick,
}: {
  column: Column;
  around: Around;
  selected: string | undefined;
  onPick: Pick;
}) {
  const { t } = useTranslation();
  const drop = useColumnDrop(column.status);
  const label = t(`board.columns.${column.status}`);
  const look = cn(
    "flex flex-col rounded-3xl bg-fill-1 transition-[box-shadow,background-color] duration-150",
    drop.dragging && drop.takes && "ring-[1.5px] ring-line-strong ring-inset",
    drop.over && "bg-accent-soft ring-2 ring-focus-ring ring-inset",
  );
  if (column.cards.length === 0)
    return (
      <section
        ref={drop.ref}
        data-column={column.status}
        data-drop={dropState(drop)}
        aria-label={t("board.laneEmpty", { column: label })}
        title={drop.dragging && drop.takes ? t("board.dropHere") : t("board.columnEmpty")}
        className={cn(look, "w-12 flex-none items-center gap-3 py-3")}
      >
        <span
          aria-hidden
          className="text-footnote font-semibold text-ink-3 tabular-nums compact:text-subhead"
        >
          {column.cards.length}
        </span>
        <span
          aria-hidden
          className="rotate-180 text-footnote font-semibold whitespace-nowrap text-ink-3 [writing-mode:vertical-rl] compact:text-subhead"
        >
          {label}
        </span>
      </section>
    );
  const headingId = `column-${column.status}`;
  return (
    <section
      ref={drop.ref}
      aria-labelledby={headingId}
      data-column={column.status}
      data-drop={dropState(drop)}
      className={cn(look, "min-h-0 min-w-57 flex-1 px-1.5 pt-1 pb-0.5")}
    >
      <h2
        id={headingId}
        className="flex h-9 items-center gap-2 px-2.5 text-footnote font-semibold text-ink-2 compact:text-subhead"
      >
        <StatusMark status={column.status} pulse />
        <span className="min-w-0 flex-1 truncate">{label}</span>
        <span className="text-ink-3 tabular-nums">{column.cards.length}</span>
      </h2>
      {/* Each column scrolls on its own under its heading, so the board never scrolls as a page; the
          padding keeps a picked card's ring and the focus outline inside the scrolled area. Only the
          vertical axis is contained: a contained x axis would keep a sideways swipe over a long
          column from reaching the board's own sideways scroll. */}
      <ul className="-mx-1.5 -mt-1 flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto overscroll-y-contain px-1.5 py-1 [scrollbar-width:thin]">
        {column.cards.map((card) => (
          <WideCard
            key={card.id}
            card={card}
            around={around}
            selected={selected === card.id}
            onPick={onPick}
          />
        ))}
      </ul>
    </section>
  );
}

/**
 * Opens the columns at the first one with cards when it is off screen, where the first columns are
 * often empty; once per visit, so a person's own scrolling stays.
 */
function useOpenAtWork(ready: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const opened = useRef(false);
  useEffect(() => {
    const row = ref.current;
    if (!ready || !row || opened.current) return;
    opened.current = true;
    const first = row.querySelector("li")?.closest("section");
    if (!first) return;
    const { direction, paddingInlineStart } = getComputedStyle(row);
    const [from, to] = [row.getBoundingClientRect(), first.getBoundingClientRect()];
    const rtl = direction === "rtl";
    const start = rtl ? from.right - to.right : to.left - from.left;
    const visible = start >= 0 && start + first.offsetWidth <= row.clientWidth;
    const by = start - Number.parseFloat(paddingInlineStart);
    if (!visible) row.scrollLeft += rtl ? -by : by;
  });
  return ref;
}

/**
 * The wide board: a pill per Bot with cards, which narrows the columns to that Bot's (its pill
 * again, or All, widens them back), then the columns side by side in Hermes's workflow order.
 */
function WideBoard({
  columns,
  around,
  search,
  onSearch,
  onPick,
}: {
  columns: Column[];
  around: Around;
  search: BoardSearch;
  onSearch: (next: Partial<BoardSearch>) => void;
  onPick: Pick;
}) {
  const { t } = useTranslation();
  const lanes = useOpenAtWork(true);
  const cards = columns.flatMap((column) => column.cards);
  const counts = new Map<string, number>();
  for (const card of cards) {
    const target = targetOf(card);
    if (target) counts.set(target, (counts.get(target) ?? 0) + 1);
  }
  const chosen = search.bot;
  const ids = [...counts.keys()];
  if (chosen && !counts.has(chosen)) ids.push(chosen);
  const known = [...around.bots.values()].filter((bot) => ids.includes(bot.id));
  const options = [
    // A Bot ID is never empty, so "" is All.
    { value: "", label: t("board.all"), count: cards.length },
    ...known.map((bot) => ({
      value: bot.id,
      label: (
        <>
          <span className="-ms-2 flex shrink-0">
            <BotFace botId={bot.id} hue={hueForBot(bot)} size={24} />
          </span>
          {bot.name}
        </>
      ),
      count: counts.get(bot.id) ?? 0,
    })),
    ...ids
      .filter((id) => !around.bots.has(id))
      .map((id) => ({ value: id, label: t("board.unknownBot"), count: counts.get(id) ?? 0 })),
  ];
  const shown = chosen
    ? columns.map((column) => ({
        ...column,
        cards: column.cards.filter((card) => targetOf(card) === chosen),
      }))
    : columns;
  return (
    <>
      <FilterPills
        label={t("board.byBot")}
        value={chosen ?? ""}
        options={options}
        onChange={(next) => onSearch({ bot: next === "" ? undefined : next })}
        className="flex-wrap"
      />
      <div
        id="board"
        ref={lanes}
        className="-mx-8 flex min-h-0 flex-1 items-stretch gap-3 overflow-x-auto px-8 pb-2 scroll-fade-x [scrollbar-width:thin]"
      >
        {shown.map((column) => (
          <Lane
            key={column.status}
            column={column}
            around={around}
            selected={search.card}
            onPick={onPick}
          />
        ))}
      </div>
    </>
  );
}

/**
 * A card on a phone: its Bot and team, when, its title and what to know, then where it stands. It
 * opens the card's page; held, it drags onto a column's pill.
 */
function PhoneCard({ card, around }: { card: BoardCard; around: Around }) {
  const { t } = useTranslation();
  const { bot, name, reason, time } = useCardFacts(card, around);
  return (
    <CardItem card={card} className="rounded-3xl">
      <Link
        to="/board/$cardId"
        params={{ cardId: card.id }}
        id={`card-${card.id}`}
        data-status={card.status}
        draggable={false}
        className="pressable block card px-4 py-3.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
      >
        <span className="flex items-center gap-2">
          <CardFace bot={bot} size={28} status={card.status} />
          <span className="min-w-0 flex-1 truncate text-footnote">
            <span className="font-medium">{name}</span>
            {bot?.section ? <span className="text-ink-3"> · {bot.section}</span> : null}
          </span>
          {time ? (
            <span className="shrink-0 text-caption text-ink-3 tabular-nums">{time}</span>
          ) : null}
        </span>
        <span className="mt-2.5 line-clamp-2 block font-heading text-body font-medium text-pretty break-words">
          {card.title}
        </span>
        {card.summary && card.status !== "todo" && !reason ? (
          <span className="mt-1 line-clamp-2 block text-footnote text-pretty break-words text-ink-2">
            {card.summary}
          </span>
        ) : null}
        {reason ? <Reason text={reason} size="phone" /> : null}
        <span className="mt-3 flex items-center gap-2.5 text-caption text-ink-3">
          <StatusChip status={card.status} className="h-6 bg-fill-1 px-2.25 text-ink" />
          {card.progress ? (
            <>
              <PartsBar done={card.progress.done} total={card.progress.total} />
              <span className="shrink-0 text-ink-2 tabular-nums">
                {t("board.progress", card.progress)}
              </span>
            </>
          ) : (
            <span className="flex-1" />
          )}
          <PriorityMark card={card} big />
          {card.goalMode ? <GoalNote big /> : null}
          {card.commentCount > 0 ? <CommentCount count={card.commentCount} big /> : null}
        </span>
      </Link>
    </CardItem>
  );
}

/**
 * Makes a column's pill a place to drop a card on, lit as a column is while a card is dragged. The
 * pills are the shared filter's buttons, found by their `data-filter`.
 */
function PillDrop({
  column,
  pills,
}: {
  column: BoardColumn;
  pills: RefObject<HTMLDivElement | null>;
}) {
  const drop = useColumnDrop(column);
  const attach = drop.ref;
  const attached = useRef<HTMLElement | null>(null);
  const state = dropState(drop);
  useLayoutEffect(() => {
    const pill = pills.current?.querySelector<HTMLElement>(`[data-filter="${column}"]`) ?? null;
    if (pill !== attached.current) {
      attached.current = pill;
      attach(pill);
    }
    if (!pill) return;
    if (state) pill.dataset.drop = state;
    else delete pill.dataset.drop;
  });
  useLayoutEffect(
    () => () => {
      attached.current = null;
      attach(null);
    },
    [attach],
  );
  return null;
}

/**
 * The phone's board: one column at a time, picked from a row of pills that names each column with
 * cards and its count. While a card is dragged every column's pill shows, and a card dropped on one
 * moves there.
 */
function PhoneBoard({
  columns,
  around,
  chosen,
  dragging,
  onSearch,
}: {
  columns: Column[];
  around: Around;
  chosen: BoardColumn;
  dragging: boolean;
  onSearch: (next: Partial<BoardSearch>) => void;
}) {
  const { t } = useTranslation();
  const pills = useRef<HTMLDivElement>(null);
  const cards = columns.find((column) => column.status === chosen)?.cards ?? [];
  const options = columns
    .filter((column) => dragging || column.cards.length > 0 || column.status === chosen)
    .map((column) => ({
      value: column.status,
      label: t(`board.columns.${column.status}`),
      count: column.cards.length,
      dot:
        column.status === "running"
          ? ("success" as const)
          : column.status === "blocked"
            ? ("warning" as const)
            : undefined,
      pulse: column.status === "blocked",
    }));
  return (
    <>
      <div
        ref={pills}
        className="[&_[data-drop=over]]:ring-2 [&_[data-drop=over]]:ring-focus-ring [&_[data-drop=over]]:ring-inset [&_[data-drop=takes]]:ring-[1.5px] [&_[data-drop=takes]]:ring-line-strong [&_[data-drop=takes]]:ring-inset"
      >
        <FilterPills
          label={t("board.byColumn")}
          value={chosen}
          options={options}
          onChange={(column) => onSearch({ column })}
          reset={null}
          className="-mx-4 px-4 scroll-fade-x"
        />
        {columns.map((column) => (
          <PillDrop key={column.status} column={column.status} pills={pills} />
        ))}
      </div>
      <div id="board">
        <section data-column={chosen} aria-label={t(`board.columns.${chosen}`)}>
          {cards.length === 0 ? (
            <p className="py-10 text-center text-footnote text-ink-3">{t("board.columnEmpty")}</p>
          ) : (
            <ul className="flex flex-col gap-2.5">
              {cards.map((card) => (
                <PhoneCard key={card.id} card={card} around={around} />
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}

/**
 * The company's board (ADR-024): Hermes's Kanban columns with every task, who is on it and where
 * it stands, kept live from Hermes's board events. In the wide frame the columns stand side by side
 * under a filter by Bot, and a card opens beside them; a phone shows one column at a time under
 * the Work switch and opens a card as its own page. A card moves by dragging it to another column
 * (on a phone, onto a column's pill) or from its menu. Every person opens tasks for any Bot.
 */
export function BoardScreen({
  search,
  onSearch,
}: {
  search: BoardSearch;
  onSearch: (next: Partial<BoardSearch>) => void;
}) {
  const { t } = useTranslation();
  const wide = useWide();
  const title = useWorkTitle(t("board.title"));
  const board = useQuery({ ...orpc.board.list.queryOptions(), meta: { ownErrorState: true } });
  const team = useBoardBots();
  // What the blocked cards wait for; the board shows them without it when it cannot be read.
  const hub = useQuery({ ...orpc.hub.board.queryOptions(), meta: { ownErrorState: true } });
  const [adding, setAdding] = useState(false);
  const [blockingId, setBlockingId] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const { move } = useMoveCard();
  useBoardLive();
  const unreachable =
    board.isError &&
    typeof board.error === "object" &&
    "code" in board.error &&
    board.error.code === "SERVICE_UNAVAILABLE";

  const columns: Column[] = board.data?.columns ?? [];
  const size = board.isSuccess ? boardSize(board.data) : 0;
  const partial = board.isSuccess && board.data.offline.length > 0;
  const showActions = size > 0 || partial;
  const around: Around = {
    bots: new Map(team.bots.map((bot) => [bot.id, bot])),
    reasons: new Map(
      (hub.data?.blocked ?? []).flatMap((card) => (card.reason ? [[card.id, card.reason]] : [])),
    ),
  };
  const inColumn = (status: BoardColumn) =>
    columns.find((column) => column.status === status)?.cards.length ?? 0;
  const cardSearch = useCardSearch(!wide && size > 0);
  const found = matching(columns, cardSearch.searched, around);
  const inFound = (status: BoardColumn) =>
    found.find((column) => column.status === status)?.cards.length ?? 0;

  const blocking = blockingId
    ? columns.flatMap((column) => column.cards).find((card) => card.id === blockingId)
    : undefined;
  const pick: Pick = (card, to) => {
    if (card.transferTo) return;
    if (to === "blocked") setBlockingId(card.id);
    else move(card, to);
  };
  const dropped = (id: string, to: BoardColumn) => {
    const card = columns.flatMap((column) => column.cards).find((each) => each.id === id);
    if (card && to !== "running" && to !== "review") pick(card, to);
  };

  const intro = () => {
    if (size === 0 || partial) return t("board.intro");
    const chosen = wide && search.bot;
    if (chosen) {
      const shown = columns
        .flatMap((column) => column.cards)
        .filter((card) => targetOf(card) === chosen).length;
      return [
        around.bots.get(chosen)?.name ?? t("board.unknownBot"),
        t("board.count", { count: shown }),
      ].join(" · ");
    }
    const running = wide ? inColumn("running") : 0;
    const waiting = inColumn("blocked");
    return [
      t("board.count", { count: size }),
      running > 0 ? t("board.running", { count: running }) : null,
      waiting > 0 ? t("board.waiting", { count: waiting }) : null,
    ]
      .filter(Boolean)
      .join(" · ");
  };
  // A phone opens at the work under way, or else at the first column with cards; while searching,
  // a chosen column the words leave empty gives way the same.
  const chosenColumn =
    search.column && (!cardSearch.searched || inFound(search.column) > 0)
      ? search.column
      : undefined;
  const phoneColumn =
    chosenColumn ??
    (inFound("running") > 0
      ? "running"
      : (found.find((column) => column.cards.length > 0)?.status ?? search.column ?? "running"));
  const noMatch = cardSearch.searched !== "" && found.every((column) => column.cards.length === 0);

  const page = (
    <Page
      title={title}
      intro={intro()}
      width="full"
      fill={wide && size > 0}
      field={cardSearch.field}
      search={cardSearch.search}
      aside={
        wide && showActions ? (
          <div className="flex items-center gap-4">
            {partial ? null : (
              <span className="flex h-11 items-center gap-1.75 text-caption text-ink-3 compact:text-footnote">
                <span aria-hidden className="size-1.75 animate-pulse rounded-full bg-success" />
                {t("board.live")}
              </span>
            )}
            <MainAction
              data-action="add-card"
              icon={<Plus aria-hidden />}
              onClick={() => setAdding(true)}
            >
              {t("board.add")}
            </MainAction>
          </div>
        ) : undefined
      }
      actions={
        !wide && showActions ? (
          <IconButton
            variant="primary"
            size="lg"
            label={t("board.add")}
            data-action="add-card"
            onClick={() => setAdding(true)}
          >
            <Plus aria-hidden strokeWidth={2} />
          </IconButton>
        ) : undefined
      }
    >
      {partial ? (
        <Notice
          id="board-offline"
          role="status"
          tone="warning"
          className="mb-4 shrink-0"
          icon={<TriangleAlert strokeWidth={2} />}
          action={
            <Button size="sm" variant="accent" onClick={() => void board.refetch()}>
              {t("common.retry")}
            </Button>
          }
        >
          {t("board.offline")}
        </Notice>
      ) : null}
      {board.isPending ? (
        <ListSkeleton label={t("common.loading")} rows={4} />
      ) : board.isError ? (
        <div data-load={unreachable ? "unreachable" : "error"}>
          <LoadError
            message={unreachable ? t("board.unreachable") : t("board.loadError")}
            retry={t("common.retry")}
            onRetry={() => void board.refetch()}
          />
        </div>
      ) : size === 0 && partial ? null : size === 0 ? (
        <EmptyState
          id="board-empty"
          action={
            <Button
              variant="primary"
              data-action="add-card"
              onClick={() => setAdding(true)}
              icon={<Plus aria-hidden strokeWidth={2} />}
            >
              {t("board.add")}
            </Button>
          }
        >
          {t("board.empty")}
        </EmptyState>
      ) : (
        <BoardDrag onMove={dropped} onActive={setDragging}>
          {/* The frame leaves 24 px under the Work switch; the board draws its pills 14 px under it. */}
          <div className={wide ? "flex min-h-0 flex-1 flex-col gap-4.5" : "-mt-2.5 space-y-3"}>
            {team.isError ? (
              <Notice
                id="board-partial"
                role="status"
                action={
                  <Button size="sm" variant="accent" onClick={() => void team.refetch()}>
                    {t("common.retry")}
                  </Button>
                }
              >
                {t("board.botsMissing")}
              </Notice>
            ) : null}
            {wide ? (
              <WideBoard
                columns={columns}
                around={around}
                search={search}
                onSearch={onSearch}
                onPick={pick}
              />
            ) : noMatch ? (
              <p
                id="board-no-match"
                role="status"
                className="py-10 text-center text-footnote text-pretty text-ink-3"
              >
                {t("board.search.noMatch", { query: cardSearch.searched })}
              </p>
            ) : (
              <PhoneBoard
                columns={found}
                around={around}
                chosen={phoneColumn}
                dragging={dragging}
                onSearch={onSearch}
              />
            )}
          </div>
        </BoardDrag>
      )}
      {adding ? (
        <NewCardSheet open onOpenChange={(open) => !open && setAdding(false)} bots={team.bots} />
      ) : null}
      {blocking && !blocking.transferTo ? (
        <BlockSheet
          title={blocking.title}
          onOpenChange={(open) => !open && setBlockingId(null)}
          onBlock={(reason) => {
            move(blocking, "blocked", { reason });
            setBlockingId(null);
          }}
        />
      ) : null}
    </Page>
  );

  if (!wide || !search.card) return page;
  return (
    <div className="flex items-start">
      <div className="min-w-0 flex-1">{page}</div>
      <CardPanel key={search.card} id={search.card} onClose={() => onSearch({ card: undefined })} />
    </div>
  );
}
