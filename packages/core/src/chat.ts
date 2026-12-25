import type {
  Ask,
  Asked,
  Author,
  ChatEvent,
  ChatInfo,
  FileChanges,
  Goal,
  HistoryItem,
  Loop,
  PlanItem,
} from "@novogent/api/schemas/chat";
import type { BackupReply } from "@novogent/api/schemas/backup-replies";
import type { CarryOn } from "@novogent/api/schemas/carry-on";
import type { ConnectionOperation } from "@novogent/api/schemas/connections";
import type { PreviewRef } from "@novogent/api/schemas/file-ref";
import type { LookoutNote } from "@novogent/api/schemas/lookout";
import type { MemoryStanding, MissingPart } from "@novogent/api/schemas/missing-parts";
import type { TurnFailure } from "@novogent/api/schemas/turn-failure";

import { helperBusy, helperOut, helpersBack } from "./chat/helpers.ts";
import type { SendStop } from "./company/budget.ts";
import { newerOperation } from "./connections/connection.ts";

/** What a Bot's face shows. "waiting" means the Bot needs the person. */
export type BotState = "idle" | "thinking" | "working" | "waiting" | "done";

/** One tool call of the running turn. */
export interface Step {
  id: string;
  tool: string;
  at: number;
  status: "running" | "done" | "error";
  /** When it finished, in epoch milliseconds (live steps only). */
  endedAt?: number;
  label?: string;
  app?: string;
  context?: string;
  args?: Record<string, string | number | boolean | null>;
  summary?: string;
  error?: string;
  seconds?: number;
  /** Progress line and percentage a long step reports. */
  message?: string;
  percent?: number;
  image?: string;
  asked?: Asked;
  allowed?: boolean;
  /** The decision an escalation step recorded, waiting for a person or answered. */
  decision?: string;
  /** The files a file edit changed. */
  changes?: FileChanges;
  /** Set on the first call of a turn Hermes did not run again: how often it had been made. */
  repeated?: number;
  /** It was held once: it names something the Bot has not read, which it looks up again. */
  looksAgain?: boolean;
  /**
   * What it brought from outside holds text that may try to instruct the Bot (live steps only:
   * Hermes's stored rows do not say).
   */
  risky?: boolean;
}

/** A helper the Bot sent off to work beside it. It may outlive the turn that sent it. */
export interface Helper {
  id: string;
  goal: string;
  /** The helper that sent this one, and the call it was sent with. */
  parent?: string;
  batch?: string;
  index: number;
  count: number;
  status: "queued" | "running" | "done" | "failed" | "stopped";
  tool?: string;
  detail?: string;
  summary?: string;
  /** What it was told while it worked and ended too soon to read. */
  unread?: string;
  /** When it began to work, and how long it took once it ended. */
  since?: number;
  seconds?: number;
  /** The start of the turn that sent it. */
  turnAt: number;
  /** When Hermes continues one that a limit or a restart cut off; null for once it is back up. */
  resumes?: number | null;
  /** Read from a stored report, which names its batch and place there but not its id. */
  reported?: true;
}

/** The parts of a reply in the order they happened: text paragraphs, thinking, steps and asks. */
export type TurnPart =
  | { kind: "text"; text: string }
  | { kind: "reasoning"; text: string }
  | { kind: "step"; id: string }
  | { kind: "ask"; id: string }
  /** A connection card the Bot opened during the turn. */
  | { kind: "connection"; id: string };

export interface TurnStatus {
  kind: "summarizing" | "summarized" | "waiting" | "note";
  text: string;
  /** Waiting until, in epoch milliseconds. */
  until?: number;
  limit?: boolean;
}

/** The reply being written right now, or the one that just ended until the history shows it. */
export interface LiveTurn {
  startedAt: number;
  /**
   * Set when the Bot started the turn itself: its helpers came back, a command finished, or it goes
   * on with a reply that stopped halfway (`carry`).
   */
  origin?: "helpers" | "command" | "resume" | "carry";
  /** The helpers whose return started it. */
  helpers?: Helper[];
  /** The person whose message the turn answers, when the server knows. */
  by?: Author;
  parts: TurnPart[];
  steps: Record<string, Step>;
  plan: { items: PlanItem[]; revision: number } | null;
  /** A transient state such as "summarizing earlier messages". */
  status: TurnStatus | null;
  links: { url: string; label?: string }[];
  /** The asks opened during this turn, so their receipt stays where they were asked. */
  asks: Record<string, Ask>;
  endedAt?: number;
  /** The stored row of the final reply, once Hermes reported it. */
  assistantRowId?: number;
  /** The backup model that writes it, because the Bot's own did not answer. */
  backup?: BackupReply;
  /** The Bot's own parts that did not answer while it wrote it. */
  without?: MissingPart[];
}

/** A file that goes with a message the person sent, as the device shows it before the history does. */
export interface LocalAttachment {
  kind: "image" | "file";
  name: string;
  /** A preview address the client made for an image. */
  preview?: string;
}

/** A message sent to the chat that the stored history does not show yet. */
export interface PendingMessage {
  id: string;
  text: string;
  at: number;
  /**
   * `sending`: on its way to the server. `sent`: the Bot took it, from this app, another app or
   * another person. `redirected`: the reply being written changed course to answer it. `steered`:
   * joins the work at its next step. `queued`: waits in Hermes's queue to run as its own turn once
   * the reply ends; `queueId` names it there.
   */
  state: "sending" | "sent" | "failed" | "redirected" | "steered" | "queued";
  /** Who wrote a message another app sent; absent for one sent from this app. */
  author?: Author;
  queueId?: string;
  /**
   * The person took this queued message back, so its leaving the queue is expected: `away` drops it
   * then, and `again` keeps it until `requeued` says where its changed copy went.
   */
  takingBack?: "away" | "again";
  attachments?: LocalAttachment[];
  /** The lookout note quote it opens with (Markdown); `text` holds the person's words after it. */
  note?: string;
  /** The stored row Hermes gave it, learned from a reaction the Bot put on it before the history held it. */
  rowId?: number;
}

/**
 * The newest message sent from this app that is still on its way. It takes the reader to it; one from
 * another device or another person leaves them where they read.
 */
export const lastSentHere = (pending: readonly PendingMessage[]): string | undefined =>
  pending.findLast((message) => message.author === undefined)?.id;

/** One emoji on a message with who gave it: `"user"` is a person, `"agent"` the Bot. */
export interface Reaction {
  emoji: string;
  author: string;
}

/**
 * The reactions on a stored row as heard live, newer than what the history read gave. `at` is when
 * the chat heard them; a person's own change waiting for the server's word has no end (Infinity), so
 * no history read made before that word drops it.
 */
export interface HeardReactions {
  reactions: Reaction[];
  at: number;
}

export interface Notice {
  key: string;
  text: string;
  level: string;
  ttlMs?: number;
}

/** How an ask ended, as the chat shows it where it was asked. */
export type Receipt =
  | { kind: "approval"; choice: "once" | "session" | "always" | "deny" }
  | { kind: "question"; answers: string[] }
  | { kind: "value" }
  | { kind: "declined" }
  | { kind: "missed" }
  /** The person wrote a message instead of answering. */
  | { kind: "instead" }
  | { kind: "expired" };

/**
 * How an answer can be taken back, by how it ended: a question's answer and a refusal by telling
 * the Bot, an `always` approval by taking it off the Bot's allowlist; an approval for once or this
 * session already ran, and a value cannot be unsaid. The server holds the final word.
 */
export function receiptUndo(receipt: Receipt): "tell" | "forget" | null {
  if (receipt.kind === "question") return "tell";
  if (receipt.kind !== "approval") return null;
  return receipt.choice === "deny" ? "tell" : receipt.choice === "always" ? "forget" : null;
}

/**
 * A side answer: a `/btw` question's answer, what a command printed, or a request the Bot works on
 * in the background, whose `id` is the session that keeps its work.
 */
export interface Aside {
  id: string;
  kind: "btw" | "command" | "background";
  question: string;
  /** Absent while the answer is on its way. */
  text?: string;
  /** A background request that did not finish; `text` says why. */
  failed?: boolean;
  at: number;
}

export interface ChatState {
  /** Settled conversation, oldest first. */
  items: HistoryItem[];
  /** Reads the page before `items`; null once the start of the chat is loaded. */
  cursor: string | null;
  /** True once the first history page arrived. */
  loaded: boolean;
  pending: PendingMessage[];
  turn: LiveTurn | null;
  /** The turn that just ended, shown as it was until the history holds its reply. */
  settled: LiveTurn | null;
  /** Turns that ended before the settled one and that the history does not hold yet either. */
  earlier: LiveTurn[];
  /**
   * Turns the stored history took over, by the id of the stored reply that holds each, so the
   * reply keeps the keys it was drawn with and a client does not draw it again from scratch.
   */
  handedOver: Record<string, LiveTurn>;
  /** How the last turn ended, until the next one starts: shows "Stopped" or the error. */
  ended: {
    status: "complete" | "error" | "interrupted";
    error?: string;
    /** The cause Hermes named, which picks the action the chat offers. */
    failure?: TurnFailure;
    recoverable?: boolean;
    /** Stopped because the person wrote instead of answering; no "Stopped" note. */
    quiet?: boolean;
    at: number;
  } | null;
  asks: Ask[];
  receipts: Record<string, Receipt>;
  /** The record of each answer given here, by ask id: what takes the answer back. */
  kept: Record<string, string>;
  helpers: Record<string, Helper>;
  /** Connection cards by operation id, each its newest frame. */
  connections: Record<string, ConnectionOperation>;
  asides: Aside[];
  notices: Notice[];
  /** What Hermes's background review saved after a turn, while this chat is open; newest last. */
  learned: { id: string; text: string; at: number }[];
  /** The lookout's note beside the chat for the person who opened it, while it shows. */
  lookout: LookoutNote | null;
  /** The reply that stopped halfway here and how it goes on; null while none does. */
  carry: CarryOn | null;
  /** A likely next message for the empty box, until the next turn or message. */
  suggestion: string | null;
  /** Whether the company's memory answers this Bot. */
  memory: MemoryStanding;
  goal: Goal | null;
  loop: Loop | null;
  info: ChatInfo;
  /** Where the pages the live reply draws are read; the stored history names its own. */
  previews: PreviewRef[];
  state: BotState;
  /**
   * A failure to show that belongs to no turn: a send that failed ("send_failed"), one the running
   * reply declined ("not_taken"), one the company's pause refused ("paused") or a budget did
   * ("budget_bot", "budget_team", "budget_teamPause", "budget_company", "budget_plan"), or a message from the Bot side.
   */
  error: string | null;
  /** The next stop is the one a message sent instead of an answer causes; it gets no note. */
  quietStop: boolean;
  /** Reactions heard since the history was read, by stored row; the timeline shows these over it. */
  reactions: Record<number, HeardReactions>;
}

export type ChatAction =
  /** `readAt`: when the read began; reactions heard after it stay, since the read may predate them. */
  | { type: "history"; items: HistoryItem[]; cursor: string | null; readAt?: number }
  | { type: "older"; items: HistoryItem[]; cursor: string | null }
  | {
      type: "sent";
      id: string;
      text: string;
      at: number;
      attachments?: LocalAttachment[];
      /** The lookout note quote it opens with (Markdown); `text` holds the words after it. */
      note?: string;
      /** The Bot waits on a question; this message takes its place. */
      insteadOfAnswer?: boolean;
    }
  /**
   * The server took the message: as a new turn, folded into the reply, instead of an answer, or
   * queued behind the reply with the id Hermes gave it.
   */
  | {
      type: "accepted";
      id: string;
      mode: "sent" | "redirected" | "steered" | "instead" | "queued";
      queueId?: string;
    }
  /**
   * The person's stored message `rowId` goes again as `text`: it and everything after it leave the
   * chat, and the new words show as message `id` on its way.
   */
  | { type: "rewound"; rowId: number; id: string; text: string; at: number }
  /** A send failed; `notTaken` when the reply declined it, `text` when it went with new words. */
  | {
      type: "sendFailed";
      id: string;
      stoppedBy?: SendStop;
      notTaken?: true;
      notKeptApart?: true;
      /** The Bot is on another computer while the workspace keeps Bots on their own. */
      otherComputer?: true;
      /** Other people read the conversation now than when it was written. */
      audienceChanged?: true;
      text?: string;
    }
  /** The person takes a failed or queued message back (to edit it, or to drop it). */
  | { type: "withdraw"; id: string }
  /** A queued message is being taken back (as `how` says), or the attempt failed and it stays (null). */
  | { type: "takingBack"; id: string; how: "away" | "again" | null }
  /**
   * A queued message went again as `text`: queued anew with the id Hermes gave it, folded into the
   * reply being written, or as its own turn when the reply ended meanwhile.
   */
  | {
      type: "requeued";
      id: string;
      text: string;
      mode: "sent" | "redirected" | "steered" | "instead" | "queued";
      queueId?: string;
    }
  | { type: "dismissNotice"; key: string }
  | { type: "answered"; askId: string; receipt: Receipt }
  /** The server kept the answer under `answer`. */
  | { type: "answerKept"; askId: string; answer: string }
  /** The answer did not reach the Bot; the ask shows again. */
  | { type: "answerFailed"; askId: string }
  | { type: "asideAsked"; id: string; kind: Aside["kind"]; question: string; at: number }
  | { type: "asideAnswered"; id: string; text: string }
  | { type: "dismissAside"; id: string }
  /** The person's own reaction change, shown before the server confirms it; null drops the row's. */
  | { type: "reactions"; rowId: number; heard: HeardReactions | null }
  | { type: "event"; event: ChatEvent; at: number };

export const initialChatState: ChatState = {
  items: [],
  cursor: null,
  loaded: false,
  pending: [],
  turn: null,
  settled: null,
  earlier: [],
  handedOver: {},
  ended: null,
  asks: [],
  receipts: {},
  kept: {},
  helpers: {},
  connections: {},
  asides: [],
  notices: [],
  learned: [],
  lookout: null,
  carry: null,
  suggestion: null,
  memory: { since: null, lost: null },
  goal: null,
  loop: null,
  info: {},
  previews: [],
  state: "idle",
  error: null,
  quietStop: false,
  reactions: {},
};

const emptyTurn = (at: number, origin?: LiveTurn["origin"], by?: Author): LiveTurn => ({
  startedAt: at,
  ...(origin ? { origin } : {}),
  ...(by ? { by } : {}),
  parts: [],
  steps: {},
  plan: null,
  status: null,
  links: [],
  asks: {},
});

/** How long a sent message may wait for the stored history before it counts as shown there. */
const PENDING_MATCH_MS = 10 * 60_000;
/** A closed question counts as missed when it closes this close to its deadline. */
const EXPIRY_SLACK_MS = 3_000;

const sameText = (a: string, b: string) =>
  a.replace(/\s+/g, " ").trim() === b.replace(/\s+/g, " ").trim();

/** Drops pending messages the stored history now holds. */
function settlePending(pending: PendingMessage[], items: HistoryItem[]): PendingMessage[] {
  if (pending.length === 0) return pending;
  const stored = items.filter(
    (item): item is Extract<HistoryItem, { kind: "message" }> =>
      item.kind === "message" && item.role === "user",
  );
  return pending.filter(
    (message) =>
      message.state === "failed" ||
      // Hermes stores a queued message only when its turn starts.
      message.state === "queued" ||
      !stored.some(
        (item) =>
          (sameText(item.text, message.text) || (!message.text && !item.text)) &&
          (item.at === null || item.at * 1000 >= message.at - PENDING_MATCH_MS),
      ),
  );
}

/** How long before a live turn's start a stored row may be dated and still belong to that turn. */
export const TURN_START_SLACK_MS = 1000;

/** The stored reply that holds a turn that ended here, once the history has it. */
function heldBy(
  turn: LiveTurn,
  items: HistoryItem[],
  handedOver: ChatState["handedOver"],
  next: LiveTurn | null,
): HistoryItem | undefined {
  if (turn.assistantRowId !== undefined) {
    return items.find((item) => item.kind === "message" && item.rowId === turn.assistantRowId);
  }
  // Without a row id, any stored reply from the turn's start until the next turn's stands for it, but
  // for one that holds an earlier turn, which ended a moment before this one began.
  return items.find(
    (item) =>
      item.kind === "message" &&
      item.role === "assistant" &&
      item.at !== null &&
      item.at * 1000 >= turn.startedAt - TURN_START_SLACK_MS &&
      (!next || item.at * 1000 < next.startedAt) &&
      !Object.hasOwn(handedOver, item.id),
  );
}

/** The turn that just ended, with the one before it kept until the history holds that one. */
const settle = (state: ChatState, turn: LiveTurn): Pick<ChatState, "settled" | "earlier"> => ({
  settled: turn,
  earlier: state.settled ? [...state.earlier, state.settled] : state.earlier,
});

/**
 * The ended turns `items` do not hold yet; the ones they do join the turns handed over. A history
 * that holds a turn has every reply before it, so an earlier turn it lacks was never stored.
 */
function handOver(
  state: ChatState,
  items: HistoryItem[],
): Pick<ChatState, "settled" | "earlier" | "handedOver"> {
  const ended = state.settled ? [...state.earlier, state.settled] : state.earlier;
  let { handedOver } = state;
  let waiting: LiveTurn[] = [];
  for (const [index, turn] of ended.entries()) {
    const holder = heldBy(turn, items, handedOver, ended[index + 1] ?? state.turn);
    if (holder) {
      handedOver = { ...handedOver, [holder.id]: turn };
      waiting = [];
    } else waiting.push(turn);
  }
  return { settled: waiting.at(-1) ?? null, earlier: waiting.slice(0, -1), handedOver };
}

/** The face's state from what the chat holds. */
export function deriveState(state: Omit<ChatState, "state">, previous: BotState): BotState {
  if (state.asks.length > 0) return "waiting";
  const turn = state.turn;
  if (turn) {
    const working =
      Object.values(turn.steps).some((step) => step.status === "running") ||
      Object.values(state.helpers).some(helperBusy) ||
      turn.parts.some((part) => part.kind === "text" && part.text);
    return working ? "working" : "thinking";
  }
  if (Object.values(state.helpers).some(helperBusy)) return "working";
  // A turn that ended after the last send settles the face, even before history shows the message.
  if (state.ended)
    return state.ended.status === "complete" && previous !== "idle" ? "done" : "idle";
  if (state.pending.some((message) => message.state === "sending" || message.state === "sent"))
    return "thinking";
  return "idle";
}

function withState(next: Omit<ChatState, "state">, previous: BotState): ChatState {
  return { ...next, state: deriveState(next, previous) };
}

/** The reactions on stored row `rowId` as the chat shows them: heard live, else as the history read them. */
export function rowReactions(state: ChatState, rowId: number): Reaction[] {
  const heard = state.reactions[rowId];
  if (heard) return heard.reactions;
  const item = state.items.find((each) => each.kind === "message" && each.rowId === rowId);
  return (item?.kind === "message" && item.reactions) || [];
}

/**
 * The loaded rows older than the newest page, which a read of that page leaves in place: someone
 * may be reading them. None when the two do not meet, since rows between them would be missing.
 */
function olderThan(page: HistoryItem[], loaded: HistoryItem[]): HistoryItem[] {
  const first = page[0]?.id;
  const from = loaded.findIndex((item) => item.id === first);
  return from > 0 ? loaded.slice(0, from) : [];
}

/** Reactions heard live that a history read begun at `readAt` may not hold yet, or on `older` rows. */
function heardSince(
  reactions: Record<number, HeardReactions>,
  readAt: number | undefined,
  older: HistoryItem[],
): Record<number, HeardReactions> {
  const unread = new Set(older.map((item) => (item.kind === "message" ? item.rowId : null)));
  const kept = Object.entries(reactions).filter(
    ([row, heard]) => (readAt !== undefined && heard.at >= readAt) || unread.has(Number(row)),
  );
  return kept.length === Object.keys(reactions).length ? reactions : Object.fromEntries(kept);
}

// The messages a running turn answers, which Hermes has stored though the history does not show them.
const ANSWERED: ReadonlySet<PendingMessage["state"]> = new Set([
  "sending",
  "sent",
  "redirected",
  "steered",
]);

/**
 * Takes reactions Hermes reported on a stored row. A row the chat does not know yet that holds a
 * person's message is the one the running turn answers: the Bot reacts to it before the history
 * shows it, so the newest such message on its way learns its row.
 */
function heardReaction(
  state: ChatState,
  rowId: number,
  role: string | undefined,
  reactions: Reaction[],
  at: number,
): ChatState {
  const next = { ...state, reactions: { ...state.reactions, [rowId]: { reactions, at } } };
  if (role !== "user") return next;
  const known =
    state.pending.some((message) => message.rowId === rowId) ||
    state.items.some((item) => item.kind === "message" && item.rowId === rowId);
  if (known) return next;
  const index = state.pending.findLastIndex(
    (message) => message.rowId === undefined && ANSWERED.has(message.state),
  );
  if (index === -1) return next;
  return {
    ...next,
    pending: state.pending.map((message, each) =>
      each === index ? { ...message, rowId } : message,
    ),
  };
}

/** Pure reducer shared by every client: history pages + live events → what the chat screen shows. */

/** The failures of a send, which taking the failed message back clears. */
const SEND_ERRORS = new Set([
  "send_failed",
  "not_taken",
  "not_kept_apart",
  "other_computer",
  "audience_changed",
  "paused",
  "budget_bot",
  "budget_team",
  "budget_teamPause",
  "budget_company",
  "budget_plan",
]);

/** The server's `AUDIENCE_CHANGED`: other people read the conversation now, so nothing was sent. */
export const audienceChanged = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === "AUDIENCE_CHANGED";

/**
 * The server's `NOT_KEPT_APART`: several people work with the Bot and its Hermes did not confirm that
 * it keeps their conversations apart, so the message was not sent.
 */
export const notKeptApart = (error: unknown): boolean =>
  typeof error === "object" && error !== null && "code" in error && error.code === "NOT_KEPT_APART";

/** The server's `OWN_COMPUTER_ONLY`: this Bot is on another computer, where the workspace's rule lets none work. */
export const onOtherComputer = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === "OWN_COMPUTER_ONLY";

/**
 * The server's `NOT_TAKEN`: the running reply declined a message meant to change or join it (it
 * had just ended), so it went nowhere. Hermes may have seen it, so only the person sends it again.
 */
export const notTakenSend = (error: unknown): boolean =>
  typeof error === "object" && error !== null && "code" in error && error.code === "NOT_TAKEN";

export function chatReducer(state: ChatState, action: ChatAction): ChatState {
  switch (action.type) {
    case "history": {
      const older = action.cursor ? olderThan(action.items, state.items) : [];
      return withState(
        {
          ...state,
          items: older.length > 0 ? [...older, ...action.items] : action.items,
          cursor: older.length > 0 ? state.cursor : action.cursor,
          loaded: true,
          ...handOver(state, action.items),
          pending: settlePending(state.pending, action.items),
          reactions: heardSince(state.reactions, action.readAt, older),
        },
        state.state,
      );
    }
    case "older": {
      const known = new Set(state.items.map((item) => item.id));
      return withState(
        {
          ...state,
          items: [...action.items.filter((item) => !known.has(item.id)), ...state.items],
          cursor: action.cursor,
        },
        state.state,
      );
    }
    case "sent":
      return withState(
        {
          ...state,
          ...(action.insteadOfAnswer ? replaceQuestions(state) : {}),
          suggestion: null,
          error: null,
          ended: null,
          pending: [
            ...state.pending,
            {
              id: action.id,
              text: action.text,
              at: action.at,
              state: "sending",
              ...(action.attachments?.length ? { attachments: action.attachments } : {}),
              ...(action.note ? { note: action.note } : {}),
            },
          ],
        },
        state.state,
      );
    case "accepted": {
      // The queue may have shown the message before this answer came back; this copy stays.
      const pending = state.pending
        .filter(
          (message) =>
            !action.queueId || message.queueId !== action.queueId || message.id === action.id,
        )
        .map((message) => {
          if (message.id !== action.id) return message;
          if (action.mode === "redirected" || action.mode === "steered")
            return { ...message, state: action.mode };
          if (action.mode === "queued" && action.queueId)
            return { ...message, state: "queued" as const, queueId: action.queueId };
          // A message the queue already showed keeps the state the queue gave it.
          if (message.state !== "sending") return message;
          return { ...message, state: "sent" as const };
        });
      if (action.mode !== "instead") return withState({ ...state, pending }, state.state);
      return withState(
        {
          ...state,
          ...replaceQuestions(state),
          pending,
          ended: state.ended ? { ...state.ended, quiet: true } : state.ended,
        },
        state.state,
      );
    }
    case "sendFailed":
      return withState(
        {
          ...state,
          error: action.notTaken
            ? "not_taken"
            : action.notKeptApart
              ? "not_kept_apart"
              : action.otherComputer
                ? "other_computer"
                : action.audienceChanged
                  ? "audience_changed"
                  : action.stoppedBy === "paused"
                    ? "paused"
                    : action.stoppedBy
                      ? `budget_${action.stoppedBy}`
                      : "send_failed",
          pending: state.pending.map((message): PendingMessage => {
            if (message.id !== action.id) return message;
            // A queued message whose change failed after it left the queue is in it no more.
            const { takingBack: _was, queueId: _old, ...rest } = message;
            return {
              ...rest,
              ...(action.text === undefined ? {} : { text: action.text }),
              state: "failed",
            };
          }),
        },
        state.state,
      );
    case "rewound": {
      const from = state.items.findIndex(
        (item) => item.kind === "message" && item.rowId === action.rowId,
      );
      // Only the newest message goes again, so the turn a chat still holds is the one it answered.
      return withState(
        {
          ...state,
          items: from === -1 ? state.items : state.items.slice(0, from),
          settled: null,
          earlier: [],
          error: null,
          ended: null,
          pending: [
            ...state.pending,
            { id: action.id, text: action.text, at: action.at, state: "sending" },
          ],
        },
        state.state,
      );
    }
    case "withdraw":
      return withState(
        {
          ...state,
          error: SEND_ERRORS.has(state.error ?? "") ? null : state.error,
          pending: state.pending.filter((message) => message.id !== action.id),
        },
        state.state,
      );
    case "takingBack":
      return {
        ...state,
        pending: state.pending.map((message) => {
          if (message.id !== action.id) return message;
          const { takingBack: _was, ...rest } = message;
          return action.how ? { ...rest, takingBack: action.how } : rest;
        }),
      };
    case "requeued": {
      // The queue may already list the new message as its own entry; this copy stays.
      const pending = state.pending
        .filter(
          (message) =>
            !action.queueId || message.queueId !== action.queueId || message.id === action.id,
        )
        .map((message): PendingMessage => {
          if (message.id !== action.id) return message;
          const { takingBack: _was, queueId: _old, ...rest } = message;
          const base = { ...rest, text: action.text };
          if (action.mode === "queued" && action.queueId)
            return { ...base, state: "queued", queueId: action.queueId };
          if (action.mode === "redirected" || action.mode === "steered")
            return { ...base, state: action.mode };
          return { ...base, state: "sent" };
        });
      return { ...state, pending };
    }
    case "dismissNotice":
      return { ...state, notices: state.notices.filter((notice) => notice.key !== action.key) };
    case "reactions": {
      if (action.heard) {
        return { ...state, reactions: { ...state.reactions, [action.rowId]: action.heard } };
      }
      const { [action.rowId]: _dropped, ...reactions } = state.reactions;
      return { ...state, reactions };
    }
    case "answered":
      return withState(
        {
          ...state,
          receipts: { ...state.receipts, [action.askId]: action.receipt },
          asks: state.asks.filter((ask) => ask.id !== action.askId),
        },
        state.state,
      );
    case "answerKept":
      return { ...state, kept: { ...state.kept, [action.askId]: action.answer } };
    case "answerFailed": {
      const { [action.askId]: _gone, ...receipts } = state.receipts;
      const ask = [state.turn, state.settled, ...state.earlier]
        .map((turn) => turn?.asks[action.askId])
        .find(Boolean);
      return withState(
        {
          ...state,
          receipts,
          asks:
            ask && !state.asks.some((each) => each.id === ask.id)
              ? [...state.asks, ask]
              : state.asks,
        },
        state.state,
      );
    }
    case "asideAsked": {
      // The answer may have arrived before the call that asked returned.
      const known = state.asides.find((aside) => aside.id === action.id);
      return {
        ...state,
        asides: [
          ...state.asides.filter((aside) => aside.id !== action.id),
          {
            id: action.id,
            kind: action.kind,
            question: action.question,
            at: known?.at ?? action.at,
            ...(known?.text !== undefined ? { text: known.text } : {}),
          },
        ],
      };
    }
    case "asideAnswered":
      return {
        ...state,
        asides: state.asides.map((aside) =>
          aside.id === action.id ? { ...aside, text: action.text } : aside,
        ),
      };
    case "dismissAside":
      return { ...state, asides: state.asides.filter((aside) => aside.id !== action.id) };
    case "event":
      return withState(applyEvent(state, action.event, action.at), state.state);
  }
}

/** Questions a message replaces: each shows that the person wrote instead, and the stop is quiet. */
function replaceQuestions(state: ChatState): Pick<ChatState, "receipts" | "asks" | "quietStop"> {
  const questions = state.asks.filter((ask) => ask.kind === "question");
  if (questions.length === 0)
    return { receipts: state.receipts, asks: state.asks, quietStop: state.quietStop };
  return {
    receipts: {
      ...state.receipts,
      ...Object.fromEntries(questions.map((ask) => [ask.id, { kind: "instead" as const }])),
    },
    asks: state.asks.filter((ask) => ask.kind !== "question"),
    quietStop: true,
  };
}

/** Hermes can resume after a summary timeout without sending a completion status. */
const moving = (turn: LiveTurn): LiveTurn =>
  turn.status?.kind === "waiting" || turn.status?.kind === "summarizing"
    ? { ...turn, status: null }
    : turn;

function applyEvent(state: ChatState, event: ChatEvent, at: number): Omit<ChatState, "state"> {
  const turn = state.turn ?? emptyTurn(at);
  const onTurn = (next: LiveTurn) => ({ ...state, turn: next });
  switch (event.type) {
    case "turn.start": {
      const back = event.origin === "helpers" ? helpersBack(Object.values(state.helpers)) : [];
      // A client that reconnects hears the start of the running turn again.
      const helpers =
        back.length > 0
          ? back
          : state.turn?.startedAt === event.at
            ? state.turn.helpers
            : undefined;
      return {
        ...state,
        turn: {
          ...emptyTurn(
            event.at,
            event.origin ?? (state.carry?.state === "running" ? "carry" : undefined),
            event.by,
          ),
          ...(helpers ? { helpers } : {}),
        },
        helpers: Object.fromEntries(
          Object.entries(state.helpers).filter(([, helper]) => !back.includes(helper)),
        ),
        settled: state.settled,
        suggestion: null,
        ended: null,
        error: null,
      };
    }
    case "text":
    case "reasoning": {
      const kind: "text" | "reasoning" = event.type;
      const next = moving(turn);
      const last = next.parts.at(-1);
      const parts: TurnPart[] =
        last && last.kind === kind
          ? [...next.parts.slice(0, -1), { kind, text: last.text + event.text }]
          : [...next.parts, { kind, text: event.text }];
      return onTurn({ ...next, parts });
    }
    case "text.break": {
      // An empty text part ends the paragraph, so the next text starts a new one.
      const last = turn.parts.at(-1);
      if (!last || last.kind !== "text" || !last.text) return state;
      return onTurn({ ...turn, parts: [...turn.parts, { kind: "text", text: "" }] });
    }
    case "step.start": {
      const { type: _type, ...started } = event;
      const step: Step = { ...started, status: "running" };
      const next = moving(turn);
      return onTurn({
        ...next,
        steps: { ...next.steps, [event.id]: step },
        parts: [
          ...next.parts.filter((p) => p.kind !== "text" || p.text),
          { kind: "step", id: event.id },
        ],
      });
    }
    case "step.progress": {
      const step = turn.steps[event.id];
      if (!step) return state;
      return onTurn({
        ...turn,
        steps: {
          ...turn.steps,
          [event.id]: {
            ...step,
            ...(event.message ? { message: event.message } : {}),
            ...(event.percent != null ? { percent: event.percent } : {}),
          },
        },
      });
    }
    case "step.risk": {
      const step = turn.steps[event.id];
      if (!step) return state;
      return onTurn({ ...turn, steps: { ...turn.steps, [event.id]: { ...step, risky: true } } });
    }
    case "step.end": {
      const step = turn.steps[event.id];
      if (!step) return state;
      // A question nobody answered in time stays where it was asked, as missed.
      const missed =
        event.asked?.outcome === "missed"
          ? Object.values(turn.asks)
              .filter((ask) => ask.kind === "question" && !state.receipts[ask.id])
              .map((ask) => ask.id)
          : [];
      return {
        ...state,
        receipts: missed.length
          ? {
              ...state.receipts,
              ...Object.fromEntries(missed.map((id) => [id, { kind: "missed" as const }])),
            }
          : state.receipts,
        turn: {
          ...turn,
          steps: {
            ...turn.steps,
            [event.id]: {
              ...step,
              status: event.ok ? "done" : "error",
              endedAt: at,
              ...(event.summary ? { summary: event.summary } : {}),
              ...(event.error ? { error: event.error } : {}),
              ...(event.seconds != null ? { seconds: event.seconds } : {}),
              ...(event.image ? { image: event.image } : {}),
              ...(event.asked ? { asked: event.asked } : {}),
              ...(event.allowed ? { allowed: true } : {}),
              ...(event.decision ? { decision: event.decision } : {}),
              ...(event.changes ? { changes: event.changes } : {}),
              ...(event.looksAgain ? { looksAgain: true } : {}),
              ...(event.repeated && !Object.values(turn.steps).some((each) => each.repeated)
                ? { repeated: event.repeated }
                : {}),
            },
          },
        },
      };
    }
    case "plan":
      // A plan never goes back to an older revision, and an emptied list removes it.
      if (turn.plan && event.revision < turn.plan.revision) return state;
      return onTurn({
        ...turn,
        plan: event.items.length > 0 ? { items: event.items, revision: event.revision } : null,
      });
    case "helper": {
      const known = state.helpers[event.id];
      const helper: Helper = {
        ...known,
        id: event.id,
        goal: event.goal || known?.goal || "",
        index: event.index,
        count: event.count,
        status: event.status,
        turnAt: known?.turnAt ?? state.turn?.startedAt ?? state.settled?.startedAt ?? at,
        ...(event.parent ? { parent: event.parent } : {}),
        ...(event.batch ? { batch: event.batch } : {}),
        ...(event.since && !known?.since ? { since: event.since } : {}),
        ...(event.tool ? { tool: event.tool } : {}),
        ...(event.detail ? { detail: event.detail } : {}),
        ...(event.summary ? { summary: event.summary } : {}),
        ...(event.unread ? { unread: event.unread } : {}),
        ...(event.seconds != null ? { seconds: event.seconds } : {}),
        ...(event.resumes !== undefined ? { resumes: event.resumes } : {}),
      };
      if (event.resumes === undefined) delete helper.resumes;
      return { ...state, helpers: { ...state.helpers, [event.id]: helper } };
    }
    case "status":
      // Hermes also writes one after a turn, when a goal pauses. No end follows it, so it opens none.
      if (!state.turn) return state;
      return onTurn({
        ...turn,
        status: {
          kind: event.kind,
          text: event.text,
          ...(event.until != null ? { until: event.until } : {}),
          ...(event.limit != null ? { limit: event.limit } : {}),
        },
      });
    case "backup": {
      if (!state.turn) return state;
      const { type: _type, ...backup } = event;
      return onTurn({ ...turn, backup });
    }
    case "ask.open": {
      if (state.asks.some((ask) => ask.id === event.ask.id)) return state;
      // Replayed after a reconnect before the Bot took the answer sent from here: it stays answered.
      const answered = state.receipts[event.ask.id] !== undefined;
      const live = state.turn
        ? {
            turn: {
              ...state.turn,
              asks: { ...state.turn.asks, [event.ask.id]: event.ask },
              parts: state.turn.parts.some((p) => p.kind === "ask" && p.id === event.ask.id)
                ? state.turn.parts
                : [...state.turn.parts, { kind: "ask" as const, id: event.ask.id }],
            },
          }
        : {};
      return { ...state, ...live, asks: answered ? state.asks : [...state.asks, event.ask] };
    }
    case "ask.close": {
      const ask = state.asks.find((each) => each.id === event.id);
      const asks = state.asks.filter((each) => each.id !== event.id);
      if (!ask || state.receipts[event.id]) return { ...state, asks };
      // Closed without an answer from here: a question past its deadline was missed; anything
      // else was answered elsewhere or withdrawn, and leaves the chat.
      const expired =
        ask.kind === "question" || ask.kind === "approval"
          ? ask.expiresAt !== undefined && at >= ask.expiresAt - EXPIRY_SLACK_MS
          : false;
      if (expired) {
        return {
          ...state,
          asks,
          receipts: {
            ...state.receipts,
            [event.id]: ask.kind === "question" ? { kind: "missed" } : { kind: "expired" },
          },
        };
      }
      const drop = (each: LiveTurn): LiveTurn => ({
        ...each,
        parts: each.parts.filter((p) => !(p.kind === "ask" && p.id === event.id)),
      });
      return {
        ...state,
        asks,
        turn: state.turn && drop(state.turn),
        settled: state.settled && drop(state.settled),
        earlier: state.earlier.map(drop),
      };
    }
    case "turn.end": {
      // Until the stored history arrives, the reply stays on screen as it was written.
      // A failed turn's text is Hermes's account of the failure, which the failure card tells.
      const text = (event.status === "error" ? "" : event.text) || textOf(turn);
      const parts = turn.parts.some((p) => p.kind === "text" && p.text)
        ? turn.parts
        : text
          ? [...turn.parts, { kind: "text" as const, text }]
          : turn.parts;
      const settled = state.turn
        ? settle(state, {
            ...turn,
            parts,
            status: null,
            endedAt: at,
            ...(event.assistantRowId != null ? { assistantRowId: event.assistantRowId } : {}),
            ...(event.backup ? { backup: event.backup } : {}),
          })
        : {};
      const interrupted = event.status === "interrupted";
      // A stopped turn takes along the helpers that had not begun; one at work says itself how it ends.
      const helpers = interrupted
        ? Object.fromEntries(
            Object.entries(state.helpers).map(([id, helper]) => [
              id,
              helper.status === "queued" && helper.resumes === undefined
                ? { ...helper, status: "stopped" as const }
                : helper,
            ]),
          )
        : state.helpers;
      return {
        ...state,
        turn: null,
        ...settled,
        helpers,
        ended: {
          status: event.status,
          at,
          ...(event.error ? { error: event.error } : {}),
          ...(event.failure ? { failure: event.failure } : {}),
          ...(event.recoverable != null ? { recoverable: event.recoverable } : {}),
          ...(interrupted && state.quietStop ? { quiet: true } : {}),
        },
        quietStop: false,
        asks: interrupted ? [] : state.asks,
      };
    }
    case "reaction":
      return heardReaction(state, event.rowId, event.role, event.reactions, at);
    case "background": {
      const known = state.asides.find((aside) => aside.id === event.id);
      const aside: Aside = {
        id: event.id,
        kind: "background",
        question: event.request ?? known?.question ?? "",
        at: event.at,
        ...(event.status === "running" ? {} : { text: event.text ?? "" }),
        ...(event.status === "failed" ? { failed: true } : {}),
      };
      return {
        ...state,
        asides: known
          ? state.asides.map((each) => (each.id === event.id ? aside : each))
          : [...state.asides, aside],
      };
    }
    case "background.dismissed":
      return { ...state, asides: state.asides.filter((aside) => aside.id !== event.id) };
    case "aside": {
      const known = state.asides.some((aside) => aside.id === event.id);
      return {
        ...state,
        asides: known
          ? state.asides.map((aside) =>
              aside.id === event.id ? { ...aside, text: event.text } : aside,
            )
          : [
              ...state.asides,
              {
                id: event.id,
                kind: "btw",
                question: event.question ?? "",
                text: event.text,
                at,
              },
            ],
      };
    }
    case "connection": {
      const operation = newerOperation(
        state.connections[event.operation.id] ?? null,
        event.operation,
      );
      const anchored =
        state.turn &&
        !state.turn.parts.some((p) => p.kind === "connection" && p.id === operation.id)
          ? {
              turn: {
                ...state.turn,
                parts: [...state.turn.parts, { kind: "connection" as const, id: operation.id }],
              },
            }
          : {};
      return {
        ...state,
        ...anchored,
        connections: { ...state.connections, [operation.id]: operation },
      };
    }
    case "link":
      if (turn.links.some((link) => link.url === event.url)) return state;
      return onTurn({
        ...turn,
        links: [...turn.links, { url: event.url, ...(event.label ? { label: event.label } : {}) }],
      });
    case "learned":
      return {
        ...state,
        learned: [...state.learned, { id: `learned-${at}`, text: event.text, at }].slice(-20),
      };
    case "notice":
      return {
        ...state,
        notices: [
          ...state.notices.filter((notice) => notice.key !== event.key),
          {
            key: event.key,
            text: event.text,
            level: event.level,
            ...(event.ttlMs != null ? { ttlMs: event.ttlMs } : {}),
          },
        ],
      };
    case "notice.clear":
      return { ...state, notices: state.notices.filter((notice) => notice.key !== event.key) };
    case "info": {
      const { type: _type, ...info } = event;
      return { ...state, info: { ...state.info, ...info } };
    }
    case "control":
      return { ...state, goal: event.goal, loop: event.loop };
    case "queue":
      return { ...state, pending: followQueue(state.pending, event, at) };
    case "error":
      return { ...state, error: event.message };
    case "sync": {
      // A turn that ended out of sight settles; the stored history, read as the stream opened,
      // holds its reply.
      const ended =
        !event.running && state.turn
          ? { ...state, turn: null, ...settle(state, { ...state.turn, status: null, endedAt: at }) }
          : state;
      return {
        ...state,
        turn: event.running ? state.turn : null,
        ...handOver(ended, state.items),
        asks: [],
        helpers: Object.fromEntries(
          Object.entries(state.helpers).filter(([, helper]) => !helperOut(helper)),
        ),
        connections: Object.fromEntries(
          Object.entries(state.connections).filter(([, operation]) => operation.settled),
        ),
        // The server sends the background requests it still keeps right after, and the note.
        asides: state.asides.filter((aside) => aside.kind !== "background"),
        lookout: null,
        carry: null,
        suggestion: null,
      };
    }
    case "said": {
      // The sending app already shows its own message, and a reconnect replays what it showed. It
      // takes the server's time, which a turn starts by: this device's clock may run ahead of it.
      const id = `said-${event.id}`;
      if (state.pending.some((message) => message.id === event.clientId || message.id === id))
        return {
          ...state,
          pending: state.pending.map((message) =>
            message.id === event.clientId ? { ...message, at: event.at } : message,
          ),
        };
      const message: PendingMessage = {
        id,
        text: event.text,
        at: event.at,
        state: event.mode === "redirected" || event.mode === "steered" ? event.mode : "sent",
        author: event.author,
        ...(event.attachments?.length ? { attachments: event.attachments } : {}),
      };
      // A short turn's history may hold the message before this event arrives.
      if (settlePending([message], state.items).length === 0) return state;
      return { ...state, pending: [...state.pending, message] };
    }
    case "preview": {
      const { file, path } = event;
      return {
        ...state,
        previews: [...state.previews.filter((each) => each.file !== file), { file, path }],
      };
    }
    case "lookout":
      return { ...state, lookout: event.note };
    case "suggestion":
      return { ...state, suggestion: event.text };
    case "carry": {
      const { carry } = event;
      // A client that connects mid-turn hears of the turn before what it goes on with.
      const goesOn = carry?.state === "running" && state.turn && !state.turn.origin;
      return {
        ...state,
        carry,
        ...(goesOn && state.turn ? { turn: { ...state.turn, origin: "carry" as const } } : {}),
      };
    }
    case "memory":
      return { ...state, memory: { since: event.since, lost: event.lost } };
    case "without": {
      const { rowId, parts: without } = event;
      const onIts = (turn: LiveTurn) =>
        turn.assistantRowId === rowId ? { ...turn, without } : turn;
      return {
        ...state,
        settled: state.settled && onIts(state.settled),
        earlier: state.earlier.map(onIts),
        // The history may have been read before the server kept this.
        items: state.items.map((item) =>
          item.kind === "message" && item.rowId === rowId ? { ...item, without } : item,
        ),
      };
    }
    case "vibe":
    case "refresh":
      return state;
  }
}

/**
 * Brings the queued messages in line with Hermes's queue: one that began its turn is shown as sent
 * above that turn; one that left without starting goes when the person took it back here, and
 * otherwise (taken back in another app, dropped by Hermes) stays as not sent, to send again; one
 * this page is still sending becomes the queued one; one queued from another app or before this
 * page opened appears.
 */
function followQueue(
  pending: PendingMessage[],
  event: Extract<ChatEvent, { type: "queue" }>,
  at: number,
): PendingMessage[] {
  const waiting = new Set(event.items.map((item) => item.id));
  const started = new Set(event.started ?? []);
  const next = pending.flatMap((message): PendingMessage[] => {
    if (message.state !== "queued" || !message.queueId || waiting.has(message.queueId))
      return [message];
    if (started.has(message.queueId)) return [{ ...message, state: "sent" }];
    if (message.takingBack === "again") return [message];
    return message.takingBack === "away" ? [] : [{ ...message, state: "failed" }];
  });
  const known = new Set(next.map((message) => message.queueId));
  for (const item of event.items) {
    if (known.has(item.id)) continue;
    // This page's own message, queued before the answer to its send came back.
    const mine = next.findIndex(
      (message) =>
        message.state === "sending" && !message.queueId && sameText(message.text, item.text),
    );
    const own = next[mine];
    if (own) next[mine] = { ...own, state: "queued", queueId: item.id };
    else
      next.push({
        id: `queued-${item.id}`,
        text: item.text,
        at,
        state: "queued",
        queueId: item.id,
        ...(item.author ? { author: item.author } : {}),
      });
  }
  return next;
}

/** The reply text written so far, its paragraphs joined. */
export function textOf(turn: LiveTurn): string {
  return turn.parts
    .filter((part): part is Extract<TurnPart, { kind: "text" }> => part.kind === "text")
    .map((part) => part.text)
    .filter(Boolean)
    .join("\n\n");
}
