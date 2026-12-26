import type {
  Board,
  BoardCard,
  BoardColumn,
  CardEvent,
  CardFile,
  CardHandling,
  CardHold,
  CardPriority,
  CardStatus,
  CardView,
} from "@novogent/api/schemas/board";
import type { Bot } from "@novogent/api/schemas/bots";
import { joinList, useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";

import {
  addDays,
  boardSize,
  type CardMove,
  cardMoves,
  checkAttachments,
  type CheckDraft,
  dateFormat,
  dayKey,
  doneInput,
  fileSize,
  findIn,
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENTS,
  moveOnBoard,
  onceInstant,
  relativeTime,
  restoreTarget,
  rosterWords,
  todaysWork,
  useBoardTicks,
} from "../index.ts";
import { useApi } from "./api.ts";
import { useCardNote } from "./card-note.ts";
import { useCheckProblem } from "./board-check.ts";
import { errorCodeOf } from "./error-key.ts";

/** The Bots with the names their machines give them, the same on cards, filters and choices. */
export function useNamedBots(machines: ReadonlyMap<string, { botName: string }>) {
  const { orpc } = useApi();
  const query = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  const bots = (query.data ?? []).map((bot) => {
    const machine = machines.get(bot.id);
    return machine ? { ...bot, name: machine.botName } : bot;
  });
  return { bots, isError: query.isError, refetch: query.refetch };
}

/**
 * Reads the board, every open card with what its Bots asked each other, and what the blocked cards
 * wait for again whenever the server says a card changed.
 */
export function useBoardLive(): void {
  const { client, orpc } = useApi();
  const queryClient = useQueryClient();
  const onChange = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: orpc.board.key() });
    void queryClient.invalidateQueries({ queryKey: orpc.hub.board.key() });
    void queryClient.invalidateQueries({ queryKey: orpc.workPlans.key() });
    void queryClient.invalidateQueries({ queryKey: orpc.cardChoices.key() });
    void queryClient.invalidateQueries({ queryKey: orpc.actions.betweenBots.key() });
  }, [orpc, queryClient]);
  useBoardTicks({ client, onChange });
}

const TODAY: ReadonlySet<string> = new Set(["now", "minutes", "hours"]);

/**
 * When something on the board happened, as the boards write it: the clock for today, otherwise the
 * day (`day`) or the day and the clock (`stamp`, for comments and history); `card` is the moment a
 * card shows: when it finished, when its current attempt started, or when it was opened.
 */
export function useWhen() {
  const { t, i18n } = useTranslation();
  const language = i18n.language;
  return useMemo(() => {
    const words = rosterWords((key, values) => t(key, values ?? {}), language);
    const clock = dateFormat(language, { hour: "2-digit", minute: "2-digit" });
    const today = (at: number, now: number) => TODAY.has(relativeTime(at, now).unit);
    const day = (at: number) => {
      const now = Date.now();
      return today(at, now) ? clock.format(at) : words.time(at, now);
    };
    const stamp = (at: number) => {
      const now = Date.now();
      return today(at, now)
        ? clock.format(at)
        : t("board.dayAt", { day: words.time(at, now), time: clock.format(at) });
    };
    // A weekday leads the Turkish line in lower case ("salı açıldı"); a line starts with a capital.
    const capital = (line: string) => line.charAt(0).toLocaleUpperCase(language) + line.slice(1);
    const coming = dateFormat(language, {
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
    /** A moment still to come: the clock for later today, the day with it otherwise. */
    const ahead = (at: number) => (dayKey(at) === dayKey(Date.now()) ? clock : coming).format(at);
    const card = (card: BoardCard): string | null => {
      if (card.status === "scheduled" && card.until)
        return capital(t("board.comesBackAt", { time: ahead(card.until) }));
      if (card.status === "done" && card.completedAt)
        return capital(t("board.finishedAt", { time: day(card.completedAt) }));
      if (card.status === "running" && card.startedAt)
        return capital(t("board.startedAt", { time: day(card.startedAt) }));
      return card.createdAt ? capital(t("board.openedAt", { time: day(card.createdAt) })) : null;
    };
    return { day, stamp, ahead, card };
  }, [language, t]);
}

/** Writes the answer of a card change into the cache and tells the person what happened. */
export function useCardChange(id: string) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  return {
    recheck: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: orpc.board.card.queryKey({ input: { id } }) }),
        queryClient.invalidateQueries({ queryKey: orpc.board.list.key() }),
      ]),
    settle: (card: CardView) => {
      queryClient.setQueryData(orpc.board.card.queryKey({ input: { id } }), card);
      void queryClient.invalidateQueries({ queryKey: orpc.board.list.key() });
    },
    failed: (error: unknown) =>
      tell({
        tone: "error",
        text:
          errorCodeOf(error) === "CARD_REFUSED" ? t("board.card.refused") : t("board.card.failed"),
      }),
  };
}

/**
 * Moves a card the way the board and the card page both do: the board shows the move at once,
 * Hermes's answer replaces it (or puts the card back with the refusal), and the notice undoes it.
 */
export function useMoveCard() {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const when = useWhen();
  const queryClient = useQueryClient();
  const listKey = orpc.board.list.queryKey();
  const mutation = useMutation(
    orpc.board.move.mutationOptions({
      onMutate: async (input) => {
        await queryClient.cancelQueries({ queryKey: listKey });
        const before = queryClient.getQueryData<Board>(listKey);
        if (before) queryClient.setQueryData(listKey, moveOnBoard(before, input.id, input.to));
        return { before, optimistic: queryClient.getQueryData<Board>(listKey) };
      },
      onError: (error, _input, context) => {
        // A board refresh may already have restored another computer's cards.
        if (context?.before && queryClient.getQueryData<Board>(listKey) === context.optimistic)
          queryClient.setQueryData(listKey, context.before);
        tell({
          tone: "error",
          text:
            errorCodeOf(error) === "CARD_REFUSED"
              ? t("board.card.refused")
              : t("board.card.failed"),
        });
      },
      onSuccess: (card) => {
        queryClient.setQueryData(orpc.board.card.queryKey({ input: { id: card.id } }), card);
      },
      onSettled: () => void queryClient.invalidateQueries({ queryKey: orpc.board.list.key() }),
    }),
  );

  // A transfer can start while a menu, a sheet or an undo notice is still open.
  const transferring = (id: string) => {
    const detail = queryClient.getQueryData<CardView>(orpc.board.card.queryKey({ input: { id } }));
    const board = queryClient.getQueryData<Board>(listKey);
    const listed = board?.columns.flatMap((column) => column.cards).find((card) => card.id === id);
    return (listed ?? detail)?.transferTo;
  };
  const move = (
    card: { id: string; status: CardStatus; until?: number | null },
    to: CardMove,
    /** Why it waits, and when a card put off comes back by itself (ms). */
    { reason, until }: { reason?: string; until?: number } = {},
  ) => {
    if (transferring(card.id)) return;
    const before = card.status;
    mutation.mutate(
      { id: card.id, to, ...(reason ? { reason } : {}), ...(until ? { until } : {}) },
      {
        onSuccess: (next) => {
          const undo = {
            label: t("board.card.undo"),
            onPress: () => {
              if (transferring(card.id)) return;
              const back = restoreTarget(before);
              const later = back === "scheduled" && card.until && card.until > Date.now();
              mutation.mutate({
                id: card.id,
                to: back,
                ...(later && card.until ? { until: card.until } : {}),
              });
            },
          };
          tell({
            tone: "success",
            text:
              to === "archived"
                ? t("board.card.archived")
                : next.until
                  ? t("board.putOff.done", { time: when.ahead(next.until) })
                  : t("board.card.moved", { column: t(`board.columns.${next.status}`) }),
            action: undo,
          });
        },
      },
    );
  };
  return { move, pending: mutation.isPending };
}

/** Whether a card standing in `status` may be dropped on `column`, by Hermes's rules. */
export const columnTakes = (status: CardStatus, column: BoardColumn): boolean =>
  status !== column && cardMoves(status).some((move) => move === column);

/** What a card shows besides itself: its Bot and, while it waits on a person, what for. */
export interface CardAround {
  bots: ReadonlyMap<string, Bot>;
  reasons: ReadonlyMap<string, string>;
}

/** One column of the board with its cards. */
export interface ShownColumn {
  status: BoardColumn;
  cards: BoardCard[];
}

/**
 * Whose card it is: the Bot a transfer is meant for until it is confirmed, and the one that did the
 * work while another Bot checks it.
 */
export const cardTarget = (card: BoardCard): string | null =>
  card.transferTo ?? card.maker ?? card.botId;

/** Whether a card is with the Bot the board is narrowed to; every Bot that is gone counts as one. */
export const cardWith = (card: BoardCard, chosen: string, around: Pick<CardAround, "bots">) => {
  const target = cardTarget(card);
  if (target === chosen) return true;
  return target !== null && !around.bots.has(chosen) && !around.bots.has(target);
};

/** The columns with only the cards whose title, summary, Bot or reason holds the searched words. */
function matching(columns: ShownColumn[], searched: string, around: CardAround): ShownColumn[] {
  if (!searched) return columns;
  const holds = (card: BoardCard) =>
    findIn(
      [
        card.title,
        card.summary,
        around.bots.get(cardTarget(card) ?? "")?.name,
        around.reasons.get(card.id),
      ]
        .filter(Boolean)
        .join("\n"),
      searched,
    ).length > 0;
  return columns.map((column) => ({ ...column, cards: column.cards.filter(holds) }));
}

/**
 * What a phone shows, one column at a time: the columns with the searched cards and the open one.
 * It opens at the work under way, or else at the first column with cards; while searching, a chosen
 * column the words leave empty gives way the same.
 */
export function phoneColumns(
  columns: ShownColumn[],
  searched: string,
  around: CardAround,
  chosen: BoardColumn | undefined,
): { found: ShownColumn[]; open: BoardColumn; noMatch: boolean } {
  const found = matching(columns, searched, around);
  const count = (status: BoardColumn) =>
    found.find((column) => column.status === status)?.cards.length ?? 0;
  const kept = chosen && (!searched || count(chosen) > 0) ? chosen : undefined;
  return {
    found,
    open:
      kept ??
      (count("running") > 0
        ? "running"
        : (found.find((column) => column.cards.length > 0)?.status ?? chosen ?? "running")),
    noMatch: searched !== "" && found.every((column) => column.cards.length === 0),
  };
}

/**
 * Today's work over the Bots: the open tasks by name, or that all are done, in `line`, and how many
 * are done. `partial`: a computer is out of reach, so no total is known; `line` is null when nothing
 * else is. Null when there is nothing to say.
 */
export function useTodaysWork(now: number) {
  const { t, i18n } = useTranslation();
  const { orpc } = useApi();
  const board = useQuery({ ...orpc.board.list.queryOptions(), meta: { ownErrorState: true } });
  const work = useMemo(() => (board.data ? todaysWork(board.data, now) : null), [board.data, now]);
  const partial = board.data !== undefined && board.data.offline.length > 0;
  if (!work && !partial) return null;
  return {
    partial,
    line: work?.open.length
      ? joinList(
          work.open.slice(0, 3).map((task) => task.title),
          i18n.language,
        )
      : partial
        ? null
        : t("roster.today.allDone"),
    count: work && !partial ? { done: work.done, total: work.total } : null,
  };
}

/** The board read for its page: its columns, what the blocked cards wait for and its line of counts. */
export function useBoardColumns(bots: readonly Bot[]) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const board = useQuery({ ...orpc.board.list.queryOptions(), meta: { ownErrorState: true } });
  // What the blocked cards wait for; the board shows them without it when it cannot be read.
  const hub = useQuery({ ...orpc.hub.board.queryOptions(), meta: { ownErrorState: true } });
  const columns: ShownColumn[] = board.data?.columns ?? [];
  const cards = columns.flatMap((column) => column.cards);
  const size = board.data ? boardSize(board.data) : 0;
  const partial = board.data !== undefined && board.data.offline.length > 0;
  const around: CardAround = {
    bots: new Map(bots.map((bot) => [bot.id, bot])),
    reasons: new Map(
      (hub.data?.blocked ?? []).flatMap((card) => {
        // Why a run failed is the engine's own technical text; the card's page keeps it folded.
        const reason = card.kind === "failed" ? t("board.stuck.failed") : card.reason;
        return reason ? [[card.id, reason]] : [];
      }),
    ),
  };
  const inColumn = (status: BoardColumn) =>
    columns.find((column) => column.status === status)?.cards.length ?? 0;
  /** How many tasks there are and how they stand; `wide` also names the running ones or one Bot's. */
  const intro = ({ wide, bot }: { wide: boolean; bot?: string }): string => {
    if (size === 0 || partial) return t("board.intro");
    if (wide && bot)
      return [
        around.bots.get(bot)?.name ?? t("board.unknownBot"),
        t("board.count", { count: cards.filter((card) => cardTarget(card) === bot).length }),
      ].join(" · ");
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
  return {
    board,
    unreachable: board.isError && errorCodeOf(board.error) === "SERVICE_UNAVAILABLE",
    columns,
    cards,
    size,
    partial,
    around,
    intro,
  };
}

/** What a card shows besides its title: its Bot, why it is blocked and when it last moved. */
export function useCardFacts(card: BoardCard, around: CardAround) {
  const { t } = useTranslation();
  const when = useWhen();
  const note = useCardNote();
  const target = cardTarget(card);
  const bot = target ? around.bots.get(target) : undefined;
  return {
    bot,
    name: bot?.name ?? (target ? t("board.unknownBot") : t("board.onNobody")),
    reason: card.transferTo ? t("board.card.transferPending") : around.reasons.get(card.id),
    note: note(card, card.quiet?.botId ? around.bots.get(card.quiet.botId)?.name : undefined),
    time: when.card(card),
  };
}

/** One card, read for its page or its panel and kept live with the board. */
export function useCard(id: string) {
  const { orpc } = useApi();
  useBoardLive();
  return useQuery({
    ...orpc.board.card.queryOptions({ input: { id } }),
    meta: { ownErrorState: true },
    retry: (count, error) => errorCodeOf(error) !== "NOT_FOUND" && count < 2,
  });
}

/** One line of a card's history in the board's words. */
export function useHistoryLine(bots: readonly Bot[]): (event: CardEvent) => string {
  const { t } = useTranslation();
  const when = useWhen();
  const name = (id: string) => bots.find((bot) => bot.id === id)?.name ?? t("board.unknownBot");
  return (event) => {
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
      case "sentBack":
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
}

/** What Hermes holds a ready card back for, or null while nothing holds it. */
export function heldBy(card: CardView): CardHold | "other" | null {
  if (card.status !== "ready" || card.waiting) return null;
  const last = card.history.findLast(({ kind }) => kind !== "commented");
  return last?.kind === "held" ? ((last.detail as CardHold | null) ?? "other") : null;
}

/** Gives a card to a Bot or takes it off everyone, and says when the change is not confirmed. */
export function useAssignCard(card: CardView, bots: readonly Bot[]) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const change = useCardChange(card.id);
  const problemOf = useCheckProblem();
  const assign = useMutation(
    orpc.board.assign.mutationOptions({
      retry: false,
      onError: async (error) => {
        const problem = problemOf(error);
        if (errorCodeOf(error) === "CARD_REFUSED") change.failed(error);
        else tell({ tone: "error", text: problem ?? t("board.card.assignmentUnconfirmed") });
        // A missing reply can leave the task between boards. Read its original ID again.
        await change.recheck();
      },
      onSuccess: async (next, input) => {
        if (next.id !== input.id || next.transferTo || next.botId !== input.botId) {
          tell({ tone: "error", text: t("board.card.assignmentUnconfirmed") });
          await change.recheck();
          return;
        }
        change.settle(next);
        const given = bots.find((each) => each.id === next.botId);
        tell({
          tone: "success",
          text: next.botId
            ? t("board.card.given", { bot: given?.name ?? t("board.unknownBot") })
            : t("board.card.takenOff"),
        });
      },
    }),
  );
  return {
    pending: assign.isPending,
    assign: (botId: string | null) => assign.mutate({ id: card.id, botId }),
  };
}

/** Adds a comment to a card; `onSent` runs once it is there. */
export function useCommentCard(id: string, onSent: () => void) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const change = useCardChange(id);
  const send = useMutation(
    orpc.board.comment.mutationOptions({
      onSuccess: (next) => {
        change.settle(next);
        onSent();
      },
      onError: () => tell({ tone: "error", text: t("board.card.commentFailed") }),
    }),
  );
  return { pending: send.isPending, send: (text: string) => send.mutate({ id, text }) };
}

/** Changes a card's words, what done means and who checks it; `onSaved` runs once Hermes has it. */
export function useEditCard(id: string, onSaved: () => void) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const change = useCardChange(id);
  const problemOf = useCheckProblem();
  const save = useMutation(
    orpc.board.edit.mutationOptions({
      onSuccess: (next) => {
        change.settle(next);
        tell({ tone: "success", text: t("board.card.saved") });
        onSaved();
      },
      onError: (error) => {
        const problem = problemOf(error);
        if (problem) tell({ tone: "error", text: problem });
        else change.failed(error);
      },
    }),
  );
  return {
    pending: save.isPending,
    /** `check` only when it changed: whoever changes it stands behind the card from then on. */
    save: ({
      check,
      ...words
    }: {
      title: string;
      body: string;
      handling?: CardHandling;
      check?: CheckDraft;
    }) => save.mutate({ id, ...words, ...(check ? doneInput(check) : {}) }),
  };
}

/** Changes how soon a Bot takes the card; the picked priority shows while it is saved. */
export function useCardPriority(card: CardView) {
  const { orpc } = useApi();
  const change = useCardChange(card.id);
  const edit = useMutation(
    orpc.board.edit.mutationOptions({ onSuccess: change.settle, onError: change.failed }),
  );
  return {
    priority: edit.isPending ? (edit.variables.priority ?? card.priority) : card.priority,
    set: (priority: CardPriority) => edit.mutate({ id: card.id, priority }),
  };
}

/** Changes what its Bot is told to do before it asks; the picked one shows while it is saved. */
export function useCardHandling(card: CardView) {
  const { orpc } = useApi();
  const change = useCardChange(card.id);
  const edit = useMutation(
    orpc.board.edit.mutationOptions({ onSuccess: change.settle, onError: change.failed }),
  );
  return {
    handling: edit.isPending ? (edit.variables.handling ?? card.handling) : card.handling,
    set: (handling: CardHandling) => edit.mutate({ id: card.id, handling }),
  };
}

/** Whether the task can still be planned: a finished or archived one starts no more. */
export const plannable = (card: CardView): boolean =>
  !card.transferTo && card.status !== "done" && card.status !== "archived";

/** Whether a start can still be put off: a task a Bot works on or that waits has started. */
export const startable = (card: CardView): boolean =>
  ["triage", "todo", "ready", "scheduled"].includes(card.status);

/** A moment as it is typed: a day on the reader's clock and minutes from its midnight. */
export interface Moment {
  day: string;
  minutes: number;
}

export const tomorrowMorning = (): Moment => ({
  day: addDays(dayKey(Date.now()), 1),
  minutes: 9 * 60,
});

export const instantOf = ({ day, minutes }: Moment): number =>
  onceInstant(day, Math.floor(minutes / 60), minutes % 60);

/** A task another one can wait for. */
export interface Waitable {
  id: string;
  title: string;
}

/** The tasks a task can be made to wait for: those not done yet, without the ones in `except`. */
export const waitableCards = (board: Board | undefined, except: ReadonlySet<string>): Waitable[] =>
  (board?.columns ?? [])
    .filter(({ status }) => status !== "done")
    .flatMap(({ cards }) => cards)
    .filter((card) => !card.transferTo && !except.has(card.id));

/** Changes which tasks this one waits for, with the way back in the notice. */
export function useWaits(card: CardView) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const change = useCardChange(card.id);
  const failed = (error: unknown) => {
    const code = errorCodeOf(error);
    if (code === "LINK_CYCLE") tell({ tone: "error", text: t("board.waits.cycle") });
    else if (code === "LINK_RUNNING") tell({ tone: "error", text: t("board.waits.running") });
    else if (code === "LINK_ELSEWHERE") tell({ tone: "error", text: t("board.waits.elsewhere") });
    else change.failed(error);
  };
  const link = useMutation(
    orpc.board.link.mutationOptions({ onSuccess: change.settle, onError: failed }),
  );
  const unlink = useMutation(
    orpc.board.unlink.mutationOptions({ onSuccess: change.settle, onError: failed }),
  );
  const said = (text: string, onPress: () => void) =>
    tell({ tone: "success", text, action: { label: t("board.card.undo"), onPress } });
  return {
    editable: plannable(card),
    pending: link.isPending || unlink.isPending,
    add: ({ id, title }: Waitable) => {
      const input = { id: card.id, waitsOn: id };
      link.mutate(input, {
        onSuccess: () => said(t("board.waits.added", { title }), () => unlink.mutate(input)),
      });
    },
    remove: ({ id, title }: Waitable) => {
      const input = { id: card.id, waitsOn: id };
      unlink.mutate(input, {
        onSuccess: () => said(t("board.waits.removed", { title }), () => link.mutate(input)),
      });
    },
  };
}

/** The tasks this one can still be made to wait for; null where nothing can be added. */
export function useNewWait(card: CardView) {
  const { editable, add, pending } = useWaits(card);
  const { orpc } = useApi();
  const board = useQuery({ ...orpc.board.list.queryOptions(), meta: { ownErrorState: true } });
  if (!editable || card.status === "running") return null;
  const except = new Set([card.id, ...card.links.map((link) => link.id)]);
  return { cards: waitableCards(board.data, except), add, pending };
}

/** Takes the picked files a task can hold and says why each other one was left out. */
export function useTakeFiles() {
  const { t, i18n } = useTranslation();
  const { tell } = useApi();
  return (files: File[], held = 0): File[] => {
    const { accepted, refused } = checkAttachments(files, held);
    const said = new Set<string>();
    for (const { file, problem } of refused) {
      // The files over the limit share one sentence, which names none of them.
      const once = problem === "tooMany" ? problem : `${problem} ${file.name}`;
      if (said.has(once)) continue;
      said.add(once);
      tell({
        tone: "error",
        text: t(`board.files.${problem}`, {
          name: file.name,
          count: MAX_ATTACHMENTS,
          size: fileSize(MAX_ATTACHMENT_BYTES, i18n.language),
        }),
      });
    }
    return accepted;
  };
}

type BoardClient = ReturnType<typeof useApi>["client"];

/** What `client.board.file` answers with. */
export type CardFileBytes = Awaited<ReturnType<BoardClient["board"]["file"]>>;

/** Keeps a removed file's bytes in memory until its undo. */
const inMemory = async (got: CardFileBytes, { name, mime }: CardFile) =>
  new File([await got.arrayBuffer()], name, { type: mime });

/**
 * Adds files to a card and takes them off, each removal undone from its notice. `sender` sends a
 * file and `keep` holds a removed one until its undo, where a client does either in its own way;
 * `drop` gets each file once it was sent or refused.
 */
export function useCardFiles(
  card: CardView,
  {
    sender,
    keep = inMemory,
    drop,
  }: { sender?: BoardClient; keep?: typeof inMemory; drop?: (file: File) => void } = {},
) {
  const { t } = useTranslation();
  const { client, tell } = useApi();
  const change = useCardChange(card.id);
  const takeFiles = useTakeFiles();
  const attach = useMutation({
    mutationFn: async (files: File[]) => {
      // One at a time: Hermes takes one change of a task after another.
      for (const file of files)
        try {
          change.settle(await (sender ?? client).board.attach({ id: card.id, file }));
        } catch {
          tell({ tone: "error", text: t("board.files.failed", { name: file.name }) });
        } finally {
          drop?.(file);
        }
    },
  });
  const read = (file: CardFile, signal?: AbortSignal): Promise<CardFileBytes> =>
    client.board.file({ id: card.id, fileId: file.id }, { signal });
  const remove = useMutation({
    mutationFn: async (file: CardFile) => {
      // Read first, because Hermes deletes it and only its bytes can bring it back.
      const kept = await keep(await read(file), file);
      change.settle(await client.board.detach({ id: card.id, fileId: file.id }));
      return kept;
    },
    onSuccess: (kept, file) =>
      tell({
        tone: "success",
        text: t("board.files.removed", { name: file.name }),
        action: { label: t("board.card.undo"), onPress: () => attach.mutate([kept]) },
      }),
    onError: (_error, file) =>
      tell({ tone: "error", text: t("board.files.removeFailed", { name: file.name }) }),
  });
  const open = !card.transferTo && card.status !== "archived";
  const busy = attach.isPending || remove.isPending;
  return {
    open,
    busy,
    adding: attach.isPending,
    read,
    remove: (file: CardFile) => remove.mutate(file),
    add: (files: File[]) => {
      const taken = takeFiles(files);
      if (taken.length && open && !busy) attach.mutate(taken);
    },
  };
}

/** A new task as its form holds it. */
export interface NewCard {
  title: string;
  body: string;
  /** Empty for nobody yet. */
  botId: string;
  goalMode: boolean;
  /** What done means and who checks it, where the form asks. */
  check?: CheckDraft;
  priority: CardPriority;
  /** What its Bot does before it asks, where the form asks. */
  handling?: CardHandling;
  waits: readonly Waitable[];
  files: readonly File[];
  until?: number;
}

/**
 * Makes a task and then adds its files one at a time; one with files waits until they are all
 * there. `onCreated` gets the new task's id; `sender` sends the files where a client has its own way.
 */
export function useCreateCard(onCreated: (id: string) => void, sender?: BoardClient) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const problemOf = useCheckProblem();
  const create = useMutation({
    mutationFn: async ({ files, until, waits, priority, ...draft }: NewCard) => {
      const card = await client.board.create({
        title: draft.title.trim(),
        body: draft.body.trim(),
        botId: draft.botId || null,
        goalMode: draft.goalMode,
        ...(draft.check ? doneInput(draft.check) : {}),
        ...(priority === "normal" ? {} : { priority }),
        ...(draft.handling ? { handling: draft.handling } : {}),
        ...(until ? { until } : {}),
        ...(waits.length ? { waitsOn: waits.map(({ id }) => id) } : {}),
        ...(files.length ? { filesFollow: true } : {}),
      });
      const failed: string[] = [];
      for (const file of files)
        await (sender ?? client).board
          .attach({ id: card.id, file })
          .catch(() => failed.push(file.name));
      // A task put off comes back by itself; any other waited only for its files.
      if (files.length && !failed.length && !until)
        await client.board.move({ id: card.id, to: "ready" }).catch(() => undefined);
      return { card, failed };
    },
    onSuccess: ({ card, failed }) => {
      void queryClient.invalidateQueries({ queryKey: orpc.board.key() });
      for (const name of failed)
        tell({ tone: "error", text: t("board.files.addedPart", { name }) });
      if (!failed.length) tell({ tone: "success", text: t("board.newCard.added") });
      onCreated(card.id);
    },
    onError: (error) =>
      tell({
        tone: "error",
        text:
          errorCodeOf(error) === "LINK_ELSEWHERE"
            ? t("board.waits.elsewhere")
            : (problemOf(error) ?? t("board.newCard.failed")),
      }),
  });
  return { pending: create.isPending, create: (card: NewCard) => create.mutate(card) };
}
