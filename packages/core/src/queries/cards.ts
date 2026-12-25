import { BOT_ACTION_DAYS, type BotAction } from "@novogent/api/schemas/actions";
import type { Bot } from "@novogent/api/schemas/bots";
import type { AnswerView, AskAnswer } from "@novogent/api/schemas/chat";
import type { DecisionView } from "@novogent/api/schemas/company";
import { draftBasisOf } from "@novogent/api/schemas/draft-basis";
import type { BlockedCard, HubBoard } from "@novogent/api/schemas/hub";
import { REMOVED_UNTIL } from "@novogent/api/schemas/put-off";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { ORPCError } from "@orpc/client";
import {
  skipToken,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useCallback, useMemo, useState } from "react";

import {
  askStanding,
  budgetStanding,
  cardStanding,
  COMPANY_SCOPE,
  dateFormat,
  dayKey,
  decisionStanding,
  doneLabel,
  limitReachedOn,
  machineLabels,
  platformName,
  requestStanding,
  rosterWords,
  startOfToday,
  type AccessRequestsState,
  type AskNeed,
  type Away,
  type Receipt,
  type ShownRequest,
  type Standing,
  type WaitingCard,
} from "../index.ts";
import { askHeading } from "./answers.ts";
import { useApi } from "./api.ts";
import { useSayBot } from "./bot-name.ts";
import { useServerZone } from "./clock.ts";
import type { useDecisionText } from "./decisions.ts";
import { useWaiting, type WaitingShell } from "./for-you.ts";

/** The parts of a line that say something, in one line. */
const parts = (...items: (string | null | undefined)[]) => items.filter(Boolean).join(" · ");

/** What a card waiting for the person asks of them: For you's filters and each card's lime tag. */
export type AskKind = "approval" | "question" | "permission";

export const ASK_KINDS = [
  "approval",
  "question",
  "permission",
] as const satisfies readonly AskKind[];

/** A company decision by what it asks: options to approve, one answer to pick, or a hand on its computer. */
export function decisionKind(view: Pick<DecisionView, "kind">): AskKind {
  if (view.kind === "takeover") return "permission";
  if (
    view.kind === "review" ||
    view.kind === "draft" ||
    view.kind === "change" ||
    view.kind === "rule"
  )
    return "approval";
  return "question";
}

/** Times as the roster writes them ("5 min", "Yesterday"). */
function useAgo(): (at: number) => string {
  const { t, i18n } = useTranslation();
  const language = i18n.language;
  return useMemo(() => {
    const words = rosterWords((key, values) => t(key, values ?? {}), language);
    return (at: number) => words.time(at, Date.now());
  }, [t, language]);
}

/**
 * The Bot a card speaks for: its name, its hue, the roster section it is filed under, and the line
 * under its name with that section and how long ago it asked. `sections` are the roster's.
 */
export function useAskerOf(
  sections: readonly { id: string; name: string }[],
  botId: string | null,
  at: number | null,
) {
  const { t, i18n } = useTranslation();
  const { orpc } = useApi();
  const ago = useAgo();
  const sayBot = useSayBot();
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  const bot = botId ? bots.data?.find((each) => each.id === botId) : undefined;
  const labels = useMemo(
    () => machineLabels(bots.data ?? [], (key, values) => t(key, values ?? {}), i18n.language),
    [bots.data, t, i18n.language],
  );
  const section = bot?.section
    ? (sections.find((each) => each.id === bot.section)?.name ?? null)
    : null;
  return {
    id: botId ?? "",
    name: bot
      ? (labels.get(bot.id)?.botName ?? bot.name)
      : botId && bots.data
        ? sayBot(null, botId)
        : t("common.loading"),
    hue: hueForBot(bot ?? { id: botId ?? "" }),
    section,
    meta: parts(section, at === null ? null : ago(at)),
  };
}

/** How many tasks cannot start before a blocked card is done, those the person may not see included. */
export const laterCount = (card: Pick<BlockedCard, "later" | "laterHidden">): number =>
  (card.later?.length ?? 0) + (card.laterHidden ?? 0);

/** Who blocked a card, what it needs, how much work waits for it and since when, as one line. */
export function useBlockedLine() {
  const { t } = useTranslation();
  const sayBot = useSayBot();
  const ago = useAgo();
  return (
    card: Pick<BlockedCard, "botId" | "kind" | "since" | "later" | "laterHidden">,
    bot: Pick<Bot, "name"> | undefined,
  ): string =>
    parts(
      card.botId ? sayBot(bot?.name, card.botId) : t("company.hub.card.nobody"),
      t(`company.hub.card.kind.${card.kind}`),
      laterCount(card) > 0 ? t("company.hub.card.later", { count: laterCount(card) }) : null,
      card.since === null ? null : ago(card.since),
    );
}

/**
 * Answers a card a Bot blocked on a person: the answer goes on the card as a comment in the
 * person's name and the card goes back to its Bot. A card that moved on meanwhile, or asks something
 * newer than `since`, takes no answer and leaves the lists.
 */
export function useAnswerCard(
  cardId: string,
  bot: Pick<Bot, "name"> | undefined,
  since?: number | null,
) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const drop = () => {
    queryClient.setQueryData(orpc.hub.board.queryKey(), (old: HubBoard | undefined) =>
      old ? { ...old, blocked: old.blocked.filter((each) => each.id !== cardId) } : old,
    );
    void queryClient.invalidateQueries({ queryKey: orpc.hub.board.key() });
    void queryClient.invalidateQueries({ queryKey: orpc.board.key() });
    void queryClient.invalidateQueries({ queryKey: orpc.goals.state.key() });
  };
  return useMutation({
    mutationFn: (text: string) =>
      client.hub.answerCard({ id: cardId, text, ...(since ? { since } : {}) }),
    onSuccess: () => {
      drop();
      tell({
        tone: "success",
        text: bot ? t("board.card.answered", { bot: bot.name }) : t("board.card.answeredNobody"),
      });
    },
    onError: (error) => {
      if (error instanceof ORPCError && error.code === "CARD_WITHDRAWN") {
        // The card and the typed answer stay: somebody who may give the Bot work can take it on.
        tell({ text: t("board.card.answerWithdrawn") });
      } else if (
        error instanceof ORPCError &&
        (error.code === "CARD_MOVED" || error.code === "NOT_FOUND")
      ) {
        drop();
        tell({ text: t("board.card.answerMoved") });
      } else tell({ tone: "error", text: t("board.card.answerFailed") });
    },
  });
}

/** An ask answered on this screen: its card stays, closed, with Undo while the answer allows. */
interface AnsweredHere {
  card: WaitingCard;
  receipt: Receipt;
  answer: string | undefined;
  /** Where the card stood when it was answered, so it closes in its place. */
  index: number;
}

/** A Bot waiting on the person, or one this screen just answered. */
export interface WaitingEntry {
  card: WaitingCard;
  done: AnsweredHere | null;
}

export type OnAskAnswered = (
  card: WaitingCard,
  receipt: Receipt,
  answer: string | undefined,
) => void;

/**
 * The waiting cards with the ones answered here kept in their places: the roster drops an ask the
 * moment it is answered, and the drawn card closes where it was instead of leaving.
 */
export function useWaitingEntries(waiting: WaitingCard[]): {
  entries: WaitingEntry[];
  answered: OnAskAnswered;
} {
  const [done, setDone] = useState<Record<string, AnsweredHere>>({});
  const entries = useMemo(() => {
    const list: WaitingEntry[] = waiting
      .filter((card) => !done[card.ask.id])
      .map((card) => ({ card, done: null }));
    const closed = Object.values(done).sort((a, b) => a.index - b.index);
    for (const each of closed)
      list.splice(Math.min(each.index, list.length), 0, { card: each.card, done: each });
    return list;
  }, [waiting, done]);
  const answered = useCallback<OnAskAnswered>(
    (card, receipt, answer) =>
      setDone((all) => ({
        ...all,
        [card.ask.id]: {
          card,
          receipt,
          answer,
          index: waiting.findIndex((each) => each.ask.id === card.ask.id),
        },
      })),
    [waiting],
  );
  return { entries, answered };
}

/**
 * Sends the person's answer to a waiting ask, refreshes today's answers, and reports an answer
 * the Bot took to `onAnswered` with its kept record, for the card to close where it stands. An
 * answer in a group keeps no record, so it cannot be taken back, as in the group itself.
 */
export function useRespond(card: WaitingCard, onAnswered?: OnAskAnswered) {
  const { client, orpc } = useApi();
  const queryClient = useQueryClient();
  return async (answer: AskAnswer, receipt: Receipt) => {
    if (card.group) {
      const choice = answer.kind === "approval" && answer.choice === "once" ? "once" : "deny";
      try {
        await client.groups.approve({ groupId: card.group.id, approvalId: card.ask.id, choice });
      } catch (error) {
        // Somebody else answered it first.
        if (error instanceof ORPCError && error.code === "CONFLICT") return false;
        throw error;
      }
      onAnswered?.(card, receipt, undefined);
      return true;
    }
    const kept = await client.bots.respond({ botId: card.bot.id, askId: card.ask.id, answer });
    void queryClient.invalidateQueries({ queryKey: orpc.bots.answers.key() });
    if (kept.answered) onAnswered?.(card, receipt, kept.answer ?? undefined);
    return kept.answered;
  };
}

/** The address prefix of a decision For you opens: `decision:<id>`. */
export const DECISION = "decision:";

/**
 * One thing waiting for the person, by what answers it: a company decision, a Bot's ask in its
 * chat or a group, a card a Bot blocked on the board, or a person asking to message a Bot. `key` is
 * what For you's `open` names; `open` turns false once it is answered on the page, and the row keeps its
 * place until the page is left. `returned`: the person had put it off and it is back.
 */
export type Waits = {
  key: string;
  kind: AskKind;
  at: number;
  open: boolean;
  returned?: boolean;
  /** Its Bot named something it is not sure of, so it comes before the others. */
  unsure?: boolean;
} & (
  | { type: "decision"; view: DecisionView }
  | { type: "ask"; entry: WaitingEntry }
  | { type: "card"; card: BlockedCard }
  | { type: "request"; request: ShownRequest }
);

/** How a waiting item stands, for putting it off. */
export function standingOf(item: Waits): Standing {
  if (item.type === "decision") return decisionStanding(item.view);
  if (item.type === "ask") return askStanding(item.entry.card);
  return item.type === "card" ? cardStanding(item.card) : requestStanding(item.request);
}

/**
 * For you's list: what the person had put off and is back, then the held messages whose Bot named a
 * gap, then the newest first, with the asks' own
 * answered state; of the blocked cards the one most work waits for leads. `later` is what they put off, the next one back first. `kindOf` says what a Bot's
 * need asks of the person.
 */
export function useWaitItems(shell: WaitingShell, kindOf: (need: AskNeed) => AskKind) {
  const { roster } = shell;
  const forYou = useWaiting(shell);
  const asks = useWaitingEntries(forYou.waiting);
  const askedAt = (botId: string) => roster.rows.find((row) => row.id === botId)?.at ?? 0;
  const ofDecision = (view: DecisionView): Waits => ({
    key: decisionStanding(view).key,
    type: "decision",
    kind: decisionKind(view),
    at: view.createdAt,
    open: true,
    unsure: (draftBasisOf(view)?.unsure.length ?? 0) > 0,
    view,
  });
  const ofAsk = (entry: WaitingEntry): Waits => ({
    key: askStanding(entry.card).key,
    type: "ask",
    kind: kindOf(entry.card.need),
    at: entry.card.group?.at ?? askedAt(entry.card.bot.id),
    open: entry.done === null,
    entry,
  });
  // Whatever its kind, a blocked card waits on the person's answer.
  const ofCard = (card: BlockedCard): Waits => ({
    key: cardStanding(card).key,
    type: "card",
    kind: "question",
    at: card.since ?? 0,
    open: true,
    card,
  });
  const ofRequest = (request: ShownRequest): Waits => ({
    key: requestStanding(request).key,
    type: "request",
    kind: "permission",
    at: request.at,
    open: !request.allowed,
    request,
  });
  const byTime = [
    ...forYou.pending.map(ofDecision),
    ...asks.entries.map(ofAsk),
    ...forYou.blocked.map(ofCard),
    ...forYou.requests.map(ofRequest),
  ]
    .map((item): Waits => {
      const off = forYou.putOffs.get(item.key);
      return { ...item, returned: off !== undefined && off.until !== REMOVED_UNTIL };
    })
    .sort(
      (a, b) =>
        Number(b.returned) - Number(a.returned) ||
        Number(b.unsure ?? false) - Number(a.unsure ?? false) ||
        b.at - a.at,
    );
  // Between them the blocked cards keep their places, the one most work waits for first.
  const isCard = (item: Waits) => item.type === "card" && !item.returned;
  const ranked = new Map(forYou.blocked.map((card, index) => [cardStanding(card).key, index]));
  const cards = byTime
    .filter(isCard)
    .sort((a, b) => (ranked.get(a.key) ?? 0) - (ranked.get(b.key) ?? 0));
  const items = byTime.map((item) => (isCard(item) ? (cards.shift() ?? item) : item));
  const listed = new Set(items.map(({ key }) => key));
  const { away } = forYou;
  const later: Away<Waits>[] = [
    ...away.pending.map(({ item, until }) => ({ item: ofDecision(item), until })),
    ...away.waiting.map(({ item, until }) => ({ item: ofAsk({ card: item, done: null }), until })),
    ...away.blocked.map(({ item, until }) => ({ item: ofCard(item), until })),
    ...away.requests.map(({ item, until }) => ({ item: ofRequest(item), until })),
  ]
    .filter(({ item }) => !listed.has(item.key))
    .sort((a, b) => a.until - b.until);
  return { ...forYou, asks, items, later };
}

type DecisionText = ReturnType<typeof useDecisionText>;

/**
 * A waiting item's words for its row: the title, a decision's amount, and the line with who
 * brought it, what it asks (approval, a question, permission) and when it is due or came; once
 * answered here, what the person did. `person` names who asks to message a Bot.
 */
export function useWaitWords(decision: DecisionText, person: (request: ShownRequest) => string) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const ago = useAgo();
  const blockedLine = useBlockedLine();
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  const words = (item: Waits): { title: string; amount?: string | null; line: string } => {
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
          ? parts(card.bot.name, card.group?.name, kind, item.at ? ago(item.at) : null)
          : parts(card.bot.name, card.group?.name, t("shell.forYou.answered.answered")),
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
      title: t("shell.forYou.request.title", { person: person(request), name }),
      line: item.open
        ? parts(platformName(request.platform), kind, ago(request.at))
        : parts(platformName(request.platform), t("messaging.request.youAllowed")),
    };
  };
  return (item: Waits) => {
    const said = words(item);
    return item.returned && item.open
      ? { ...said, line: parts(t("shell.forYou.later.returned"), said.line) }
      : said;
  };
}

/** What the person answered since midnight: a decision they settled or a Bot's ask. */
export type Answered =
  | { kind: "decision"; view: DecisionView; at: number }
  | { kind: "ask"; answer: AnswerView; at: number };

export const answeredKey = (each: Answered): string =>
  each.kind === "decision" ? `${DECISION}${each.view.id}` : `answer:${each.answer.id}`;

/**
 * What the person `me` answered since midnight, newest first: the decisions they settled and their
 * answers to Bots' asks, leaving out the asks answered on this page (`kept`), which stay in the
 * list above as answered.
 */
export function useAnsweredToday(
  me: string | null | undefined,
  kept: ReadonlySet<string>,
): Answered[] {
  const { orpc } = useApi();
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

/** Today's answer in words for its row: what it was about, who asked, what was done and when. */
export function useAnsweredWords(decision: DecisionText) {
  const sayBot = useSayBot();
  const { t, i18n } = useTranslation();
  const { orpc } = useApi();
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  const clock = dateFormat(i18n.resolvedLanguage ?? i18n.language, { timeStyle: "short" });
  return (each: Answered): { title: string; amount: string | null; line: string } => {
    if (each.kind === "decision") {
      const { view } = each;
      const did =
        view.kind === "review"
          ? view.review?.every((item) => item.verdict === "approve")
            ? t("shell.forYou.answered.approved")
            : t("shell.forYou.answered.reviewed")
          : t("shell.forYou.answered.answered");
      return {
        title: decision.title(view),
        amount: decision.amount(view),
        line: parts(view.bot ? decision.botName(view.bot) : null, did, clock.format(each.at)),
      };
    }
    const { answer } = each;
    const did = answer.undone
      ? t("asks.done.back")
      : answer.choice
        ? t(`asks.receipt.${answer.choice}`)
        : t("shell.forYou.answered.answered");
    const bot = bots.data?.find((candidate) => candidate.id === answer.botId);
    return {
      title:
        answer.asked ?? t(`roster.tag.${answer.kind === "value" ? "permission" : answer.kind}`),
      amount: null,
      line: parts(sayBot(bot?.name, answer.botId), did, clock.format(each.at)),
    };
  };
}

/**
 * The answers to one person's request to message a Bot: Allow and Undo with what they say, and the
 * Bot's people list refreshed after either, since it lists who may write.
 */
export function useAccessAnswer(
  request: ShownRequest,
  access: Pick<AccessRequestsState, "allow" | "undo">,
  { person, name }: { person: string; name: string },
) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const refreshPeople = () =>
    void queryClient.invalidateQueries({ queryKey: orpc.messaging.people.key() });
  const values = { person, name, platform: platformName(request.platform) };

  const allow = async () => {
    setBusy(true);
    try {
      const result = await access.allow(request);
      if (result === "gone") tell({ text: t("messaging.request.gone", values) });
      else refreshPeople();
    } catch (error) {
      const kept = error instanceof ORPCError && error.code === "NOT_KEPT_APART";
      tell({
        tone: "error",
        text: t(kept ? "messaging.request.notKeptApart" : "messaging.request.allowFailed", values),
      });
    } finally {
      setBusy(false);
    }
  };

  const undo = async () => {
    setBusy(true);
    try {
      await access.undo(request);
      refreshPeople();
      tell({ text: t("messaging.people.removed", values) });
    } catch {
      tell({ tone: "error", text: t("messaging.people.removeFailed", values) });
    } finally {
      setBusy(false);
    }
  };
  return { values, busy, allow, undo };
}

/**
 * The company's budget past its warning share, and the day it runs out at this month's rate so
 * far; null while it is under that share, has no budget, or is already stopped at the limit.
 */
export function useBudgetWarning(
  money: (cents: number) => string,
): { line: string; canEdit: boolean } | null {
  const { t, i18n } = useTranslation();
  const { orpc } = useApi();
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
  return {
    canEdit: budget.data.canEdit,
    line: reached
      ? t("shell.forYou.budget.reachedOn", {
          ...values,
          date: dateFormat(i18n.resolvedLanguage ?? i18n.language, {
            day: "numeric",
            month: "long",
            timeZone: zone,
          }).format(reached),
        })
      : t("shell.forYou.budget.lasts", values),
  };
}

const ACTIONS_PAGE = 50;

/** What a Bot did: each tool call the plugin recorded, newest first, by the reader's day. */
export function useBotActions(botId: string) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const log = useInfiniteQuery({
    ...orpc.actions.list.infiniteOptions({
      input: (cursor: string | undefined) => ({ botId, cursor, limit: ACTIONS_PAGE }),
      initialPageParam: undefined,
      getNextPageParam: (page) => page.next ?? undefined,
    }),
    meta: { ownErrorState: true },
  });
  return {
    log,
    /** How many days the server keeps them. */
    kept: BOT_ACTION_DAYS,
    days: byDay(log.data?.pages.flatMap((page) => page.actions) ?? []),
    words: (action: BotAction) => {
      const label = doneLabel(action.tool, action.outcome !== "ok");
      return {
        title: "name" in label ? label.name : t(label.key),
        line: parts(
          action.outcome === "ok" ? null : t(`actions.${action.outcome}`),
          action.summary ?? t("actions.private"),
        ),
      };
    },
  };
}

/** Actions by the reader's day they ran on, newest day first, as they arrive newest first. */
function byDay(actions: BotAction[]): { key: string; day: Date; actions: BotAction[] }[] {
  const days: { key: string; day: Date; actions: BotAction[] }[] = [];
  for (const action of actions) {
    const key = dayKey(action.at.getTime());
    const last = days.at(-1);
    if (last?.key === key) last.actions.push(action);
    else days.push({ key, day: action.at, actions: [action] });
  }
  return days;
}
