import type {
  Ask,
  Attachment,
  Author,
  BoardEvent,
  Deliverable,
  HistoryItem,
  PlanItem,
  SecretAnswer,
} from "@novogent/api/schemas/chat";
import type { BackupReply } from "@novogent/api/schemas/backup-replies";
import type { MissingPart } from "@novogent/api/schemas/missing-parts";
import type { FileRestore } from "@novogent/api/schemas/checkpoints";
import type { ConnectionOperation } from "@novogent/api/schemas/connections";
import { personId } from "@novogent/api/schemas/person";
import type { ListedRun } from "@novogent/api/schemas/routines";
import type { ScanEnd } from "@novogent/api/schemas/scan-requests";
import type { OfferAnswer } from "@novogent/api/schemas/settings-offers";
import type { PlanEnd } from "@novogent/api/schemas/plan-end";
import type { MailCame } from "@novogent/api/schemas/mail-came";
import type { WaitEnd } from "@novogent/api/schemas/wait-end";
import type { TurnFailure } from "@novogent/api/schemas/turn-failure";

import {
  TURN_START_SLACK_MS,
  type ChatState,
  type Helper,
  type LiveTurn,
  type LocalAttachment,
  type PendingMessage,
  type Step,
  type TurnStatus,
} from "../chat.ts";
import { stepEvent, type StepEvent } from "./steps.ts";
import { needsTimeHeader } from "./times.ts";

/** A run of steps and thinking between two paragraphs of a reply: one work line on screen. */
export interface WorkGroup {
  kind: "work";
  id: string;
  steps: Step[];
  reasoning: string;
  /** Still being worked on (the last group of a live turn). */
  live: boolean;
  /** Pictures its steps produced or looked at. */
  images: string[];
}

export interface TextGroup {
  kind: "text";
  id: string;
  text: string;
  /** Files the paragraph hands over: pictures to show, documents to download. */
  files?: Deliverable[];
  rowId: number | null;
  reactions?: { emoji: string; author: string }[];
  /** The paragraph is still being written. */
  streaming: boolean;
}

export interface AskGroup {
  kind: "ask";
  id: string;
  ask: Ask;
  /** Still waiting for the person. */
  open: boolean;
}

/** A connection card, drawn where the Bot opened it. */
export interface ConnectionGroup {
  kind: "connection";
  id: string;
  operation: ConnectionOperation;
}

/** A routine the Bot created or a task it opened, drawn right after the step that did it. */
export interface EventGroup extends StepEvent {
  kind: "event";
  id: string;
}

/** The Bot made one call so often that Hermes stopped running it, and changes its approach. */
export interface RepeatGroup {
  kind: "repeat";
  id: string;
  tries: number;
}

export type TurnGroup =
  | WorkGroup
  | TextGroup
  | AskGroup
  | ConnectionGroup
  | EventGroup
  | RepeatGroup;

export type TimelineEntry =
  | { kind: "time"; id: string; at: number }
  | {
      kind: "user";
      id: string;
      text: string;
      at: number | null;
      rowId: number | null;
      attachments: (Attachment | LocalAttachment)[];
      reactions?: { emoji: string; author: string }[];
      /** Set while the message is not in the stored history yet. */
      pending?: PendingMessage["state"];
      /** The message's id while pending, for retry or edit. */
      pendingId?: string;
      /** Who wrote it, when the chat knows: compare `author.id` with the person reading. */
      author?: Author;
      /** The lookout note quote it opened with (Markdown); `text` holds the words after it. */
      note?: string;
    }
  /** Another Bot (`bot`, by its id) wrote to this one; its reply is the turn that follows. */
  | {
      kind: "teammate";
      id: string;
      bot: string;
      text: string;
      at: number | null;
      rowId: number | null;
    }
  /**
   * The Bot picked the chat up by itself: its helpers came back, a command finished, a routine
   * (`routine`, by its name) brought a result, a decision (`decision`, by its id) was made, the
   * board told it about its tasks (`board`), a person (`by`) answered its request for a secret
   * (`secret`: what it asked for and whether the action took the value), or the link a person
   * (`by`) started on its scan card ended (`scan`: how, and what it linked), or they answered the
   * settings it offered (`settings`, with what they chose as `offer`), or it goes on with a reply
   * that stopped halfway (`carry`) or after something it waited for (`wait`), or it reads how a plan it handed over ended (`plan`), or a person's mail came to its address (`mail`). `helpers` are the ones that came back, with what each brought.
   */
  | {
      kind: "wake";
      id: string;
      origin:
        | "helpers"
        | "command"
        | "resume"
        | "routine"
        | "decision"
        | "board"
        | "answer"
        | "secret"
        | "scan"
        | "settings"
        | "carry"
        | "wait"
        | "plan"
        | "mail";
      at: number | null;
      helpers?: Helper[];
      routine?: string;
      decision?: string;
      board?: BoardEvent[];
      secret?: SecretAnswer;
      scan?: ScanEnd;
      offer?: OfferAnswer;
      wait?: WaitEnd;
      plan?: PlanEnd;
      mail?: MailCame;
      by?: Author;
    }
  | {
      kind: "turn";
      id: string;
      /** The teammate this reply answers, by Bot id; none for a reply to the person. */
      to?: string;
      /** Being written now. */
      live: boolean;
      groups: TurnGroup[];
      plan: PlanItem[] | null;
      links: { url: string; label?: string }[];
      status: TurnStatus | null;
      startedAt: number | null;
      endedAt: number | null;
      /** The backup model that wrote it, because the Bot's own did not answer. */
      backup?: BackupReply;
      /** The Bot's own parts that did not answer while it wrote it. */
      without?: MissingPart[];
    }
  /**
   * A routine's result: the run's words (`text`), as Hermes wrote them into the chat or as the list
   * of runs gives them. `reviewed`: the routine hands each result to the Bot, and the turn that
   * follows is the Bot's review of it. `run` is the run itself when the chat knows it.
   */
  | {
      kind: "routine";
      id: string;
      at: number | null;
      name: string;
      text: string | null;
      reviewed: boolean;
      run?: ListedRun;
    }
  | { kind: "compaction"; id: string; at: number | null; count?: number }
  /** A turn that did not finish, after whatever it did; `error` is Hermes's own words for why. */
  | { kind: "failed"; id: string; at: number | null; error?: string; failure?: TurnFailure }
  | { kind: "stopped"; id: string; at: number | null }
  /** Hermes's background review saved a memory or changed a skill; `text` is its own summary. */
  | { kind: "learned"; id: string; text: string; at: number }
  /** A person put files back from one of the chat's snapshots. */
  | { kind: "restore"; id: string; at: number; restore: FileRestore };

type TurnEntry = Extract<TimelineEntry, { kind: "turn" }>;

const ms = (seconds: number | null) => (seconds === null ? null : seconds * 1000);

/** Merges a turn's successive plans by item id, as Hermes merges them. */
function mergePlan(plan: PlanItem[] | null, next: PlanItem[]): PlanItem[] {
  if (!plan) return next;
  const byId = new Map(plan.map((item) => [item.id, item]));
  for (const item of next) byId.set(item.id, item);
  return [...byId.values()];
}

/** A stored step as the chat draws it. */
export function stepOf(item: Extract<HistoryItem, { kind: "step" }>): Step {
  return {
    id: item.id,
    tool: item.tool,
    at: ms(item.at) ?? 0,
    status: item.ok ? "done" : "error",
    ...(item.label ? { label: item.label } : {}),
    ...(item.app ? { app: item.app } : {}),
    ...(item.context ? { context: item.context } : {}),
    ...(item.args ? { args: item.args } : {}),
    ...(item.summary ? { summary: item.summary } : {}),
    ...(item.image ? { image: item.image } : {}),
    ...(item.asked ? { asked: item.asked } : {}),
    ...(item.decision ? { decision: item.decision } : {}),
    ...(item.changes ? { changes: item.changes } : {}),
    ...(item.repeated ? { repeated: item.repeated } : {}),
    ...(item.looksAgain ? { looksAgain: true } : {}),
  };
}

/** The stored history as entries: each person's message, then the Bot's reply as one turn. */
function fromHistory(items: HistoryItem[]): TimelineEntry[] {
  const out: TimelineEntry[] = [];
  let turn: TurnEntry | null = null;
  // The teammate whose message the next turn answers.
  let replyTo: string | null = null;
  const flush = () => {
    if (turn && turn.groups.length > 0) out.push(turn);
    turn = null;
    replyTo = null;
  };
  const current = (item: HistoryItem): TurnEntry => {
    turn ??= {
      kind: "turn",
      id: `turn-${item.id}`,
      ...(replyTo ? { to: replyTo } : {}),
      live: false,
      groups: [],
      plan: null,
      links: [],
      status: null,
      startedAt: ms(item.at),
      endedAt: null,
    };
    if (item.at !== null) turn.endedAt = item.at * 1000;
    return turn;
  };
  const work = (entry: TurnEntry, id: string): WorkGroup => {
    const last = entry.groups.at(-1);
    if (last?.kind === "work") return last;
    const group: WorkGroup = {
      kind: "work",
      id: `work-${id}`,
      steps: [],
      reasoning: "",
      live: false,
      images: [],
    };
    entry.groups.push(group);
    return group;
  };

  for (const item of items) {
    switch (item.kind) {
      case "compaction":
        flush();
        out.push({
          kind: "compaction",
          id: item.id,
          at: ms(item.at),
          ...(item.count !== undefined ? { count: item.count } : {}),
        });
        break;
      case "step": {
        const entry = current(item);
        const group = work(entry, item.id);
        const step = stepOf(item);
        group.steps.push(step);
        if (item.image) group.images.push(item.image);
        if (item.plan) entry.plan = mergePlan(entry.plan, item.plan);
        const made = stepEvent(step);
        if (made) entry.groups.push({ kind: "event", id: `event-${item.id}`, ...made });
        if (step.repeated)
          entry.groups.push({ kind: "repeat", id: `repeat-${item.id}`, tries: step.repeated });
        break;
      }
      case "message":
        if (item.role === "user" && item.via === "teammate" && item.teammate) {
          flush();
          out.push({
            kind: "teammate",
            id: item.id,
            bot: item.teammate,
            text: item.text,
            at: ms(item.at),
            rowId: item.rowId,
          });
          replyTo = item.teammate;
          break;
        }
        if (item.role === "user" && item.via === "board" && item.board) {
          flush();
          out.push({
            kind: "wake",
            id: `wake-${item.id}`,
            origin: "board",
            at: ms(item.at),
            board: item.board,
          });
          break;
        }
        if (item.role === "user" && item.via === "helpers") {
          flush();
          const count = item.helpers?.length ?? 0;
          out.push({
            kind: "wake",
            id: item.id,
            origin: "helpers",
            at: ms(item.at),
            ...(item.helpers
              ? {
                  helpers: item.helpers.map((report, index) => ({
                    ...report,
                    id: `${item.id}-${index}`,
                    index: report.index ?? index,
                    count,
                    reported: true as const,
                    turnAt: ms(item.at) ?? 0,
                  })),
                }
              : {}),
          });
          break;
        }
        // A decision brought to the Bot: an event in the chat, not a message anybody typed.
        if (item.role === "user" && item.via === "decision" && item.decision) {
          flush();
          out.push({
            kind: "wake",
            id: `wake-${item.id}`,
            origin: "decision",
            at: ms(item.at),
            decision: item.decision,
          });
          break;
        }
        // A person took back an answer: the Bot reads why, the chat shows the event.
        if (item.role === "user" && item.via === "answer") {
          flush();
          out.push({ kind: "wake", id: `wake-${item.id}`, origin: "answer", at: ms(item.at) });
          break;
        }
        if (item.role === "user" && item.via === "carry") {
          flush();
          out.push({ kind: "wake", id: `wake-${item.id}`, origin: "carry", at: ms(item.at) });
          break;
        }
        if (item.role === "user" && item.via === "wait" && item.wait) {
          flush();
          const { wait } = item;
          out.push({ kind: "wake", id: `wake-${item.id}`, origin: "wait", at: ms(item.at), wait });
          break;
        }
        if (item.role === "user" && item.via === "plan" && item.plan) {
          flush();
          const { plan } = item;
          out.push({ kind: "wake", id: `wake-${item.id}`, origin: "plan", at: ms(item.at), plan });
          break;
        }
        if (item.role === "user" && item.via === "mail" && item.mail) {
          flush();
          const { mail } = item;
          out.push({ kind: "wake", id: `wake-${item.id}`, origin: "mail", at: ms(item.at), mail });
          break;
        }
        // A person answered the Bot's request for a secret: the Bot reads how it went, the chat
        // shows who gave what and whether it was taken.
        if (item.role === "user" && item.via === "secret" && item.secret) {
          flush();
          out.push({
            kind: "wake",
            id: `wake-${item.id}`,
            origin: "secret",
            at: ms(item.at),
            secret: item.secret,
            ...(item.author ? { by: item.author } : {}),
          });
          break;
        }
        // The link a person started on the Bot's scan card ended: the Bot reads how, the chat
        // shows it, and the card reads its last state from the same row.
        if (item.role === "user" && item.via === "scan" && item.scan) {
          flush();
          out.push({
            kind: "wake",
            id: `wake-${item.id}`,
            origin: "scan",
            at: ms(item.at),
            scan: item.scan,
            ...(item.author ? { by: item.author } : {}),
          });
          break;
        }
        // A person applied or declined the settings the Bot offered, told the same way.
        if (item.role === "user" && item.via === "settings" && item.offer) {
          flush();
          out.push({
            kind: "wake",
            id: `wake-${item.id}`,
            origin: "settings",
            at: ms(item.at),
            offer: item.offer,
            ...(item.author ? { by: item.author } : {}),
          });
          break;
        }
        // A routine's result: written into the chat as it is, or handed to the Bot for its review.
        if (item.via === "routine") {
          flush();
          out.push({
            kind: "routine",
            id: `routine-${item.id}`,
            at: ms(item.at),
            name: item.routine ?? "",
            text: item.text.trim() || null,
            reviewed: item.role === "user",
          });
          break;
        }
        if (item.role === "user") {
          flush();
          out.push({
            kind: "user",
            id: item.id,
            text: item.text,
            at: ms(item.at),
            rowId: item.rowId,
            attachments: item.attachments ?? [],
            ...(item.reactions ? { reactions: item.reactions } : {}),
            ...(item.author ? { author: item.author } : {}),
            ...(item.note ? { note: item.note } : {}),
          });
          break;
        }
        if (item.via === "stopped") {
          flush();
          out.push({ kind: "stopped", id: item.id, at: ms(item.at) });
          break;
        }
        if (item.via === "failed") {
          flush();
          out.push({ kind: "failed", id: item.id, at: ms(item.at), ...item.failed });
          break;
        }
        {
          const entry = current(item);
          if (item.backup) entry.backup = item.backup;
          if (item.without) entry.without = item.without;
          if (item.reasoning) work(entry, item.id).reasoning += item.reasoning;
          entry.groups.push({
            kind: "text",
            id: item.id,
            text: item.text,
            ...(item.files ? { files: item.files } : {}),
            rowId: item.rowId,
            streaming: false,
            ...(item.reactions ? { reactions: item.reactions } : {}),
          });
        }
        break;
    }
  }
  flush();
  return out;
}

// A file the reply hands over shows as a card once the stored history names it; until then its
// `MEDIA:` line is not shown as words.
const FILE_TAG_LINE = /^[ \t]*[`"'*_]{0,3}MEDIA:\s*\S.*$/gim;
const withoutFileTags = (text: string) =>
  text.includes("MEDIA:")
    ? text
        .replace(FILE_TAG_LINE, "")
        .replace(/\n{3,}/g, "\n\n")
        .trim()
    : text;

/** A live (or just-ended) turn as an entry. */
function fromLive(
  turn: LiveTurn,
  asks: Ask[],
  live: boolean,
  connections: Record<string, ConnectionOperation>,
): TurnEntry {
  const groups: TurnGroup[] = [];
  const open = new Set(asks.map((ask) => ask.id));
  const lastText = turn.parts.findLastIndex((part) => part.kind === "text" && part.text);
  turn.parts.forEach((part, index) => {
    const last = groups.at(-1);
    if (part.kind === "text") {
      const text = withoutFileTags(part.text);
      if (!text) return;
      groups.push({
        kind: "text",
        id: `live-${turn.startedAt}-${index}`,
        text,
        rowId: !live && index === lastText ? (turn.assistantRowId ?? null) : null,
        streaming: live && index === turn.parts.length - 1,
      });
      return;
    }
    if (part.kind === "connection") {
      const operation = connections[part.id];
      if (operation) groups.push({ kind: "connection", id: part.id, operation });
      return;
    }
    if (part.kind === "ask") {
      const ask = asks.find((each) => each.id === part.id) ?? turn.asks[part.id];
      if (ask) groups.push({ kind: "ask", id: part.id, ask, open: open.has(part.id) });
      return;
    }
    const group: WorkGroup =
      last?.kind === "work"
        ? last
        : {
            kind: "work",
            id: `work-${turn.startedAt}-${index}`,
            steps: [],
            reasoning: "",
            live: false,
            images: [],
          };
    if (group !== last) groups.push(group);
    if (part.kind === "reasoning") group.reasoning += part.text;
    else {
      const step = turn.steps[part.id];
      if (step) {
        group.steps.push(step);
        if (step.image) group.images.push(step.image);
        const made = stepEvent(step);
        if (made) groups.push({ kind: "event", id: `event-${step.id}`, ...made });
        if (step.repeated)
          groups.push({ kind: "repeat", id: `repeat-${step.id}`, tries: step.repeated });
      }
    }
  });
  if (live) {
    // An ask the turn raised before this client joined is drawn at its end.
    for (const ask of asks) {
      if (!groups.some((group) => group.kind === "ask" && group.id === ask.id)) {
        groups.push({ kind: "ask", id: ask.id, ask, open: true });
      }
    }
  }
  const tail = groups.at(-1);
  if (live) {
    if (tail?.kind === "work") tail.live = true;
    // With nothing to show yet, the turn still shows that the Bot is thinking.
    else if (!tail || tail.kind !== "text")
      groups.push({
        kind: "work",
        id: `work-${turn.startedAt}-start`,
        steps: [],
        reasoning: "",
        live: true,
        images: [],
      });
  }
  return {
    kind: "turn",
    id: `live-${turn.startedAt}`,
    live,
    groups,
    plan: turn.plan?.items ?? null,
    links: turn.links,
    status: live ? turn.status : null,
    startedAt: turn.startedAt,
    endedAt: turn.endedAt ?? null,
    ...(turn.backup ? { backup: turn.backup } : {}),
    ...(turn.without ? { without: turn.without } : {}),
  };
}

function pendingEntry(message: PendingMessage): TimelineEntry {
  return {
    kind: "user",
    id: `pending-${message.id}`,
    text: message.text,
    at: message.at,
    rowId: null,
    attachments: message.attachments ?? [],
    pending: message.state,
    pendingId: message.id,
    ...(message.author ? { author: message.author } : {}),
    ...(message.note ? { note: message.note } : {}),
  };
}

/** An entry the turn after it answers: a message, a wake, or a routine result the Bot reviews. */
const opensExchange = (entry: TimelineEntry | null | undefined): boolean =>
  entry?.kind === "user" ||
  entry?.kind === "wake" ||
  entry?.kind === "teammate" ||
  (entry?.kind === "routine" && entry.reviewed);

const entryAt = (entry: TimelineEntry): number | null =>
  entry.kind === "turn" ? entry.startedAt : entry.kind === "time" ? entry.at : entry.at;
/** When an entry ended: a reply's last row, any other entry's own time. */
export const entryEnd = (entry: TimelineEntry): number | null =>
  entry.kind === "turn" ? (entry.endedAt ?? entry.startedAt) : entryAt(entry);

/** Group kinds whose id is only a drawing key; an ask's or a connection's id names it. */
const KEYED = new Set<TurnGroup["kind"]>(["work", "text", "event"]);

/** A live turn the history took over, with the stored reply that holds it. */
interface HandedTurn {
  holder: TurnGroup;
  live: TurnEntry;
}

/**
 * A stored turn under the keys its live turns were drawn with, so the steps a person opened stay
 * open, a page a Bot drew keeps running and focus stays where it was when the history takes a reply
 * over. One stored turn holds several live ones when a page's button or another unseen prompt began
 * the later ones. A live turn's groups give their keys only to stored groups of the same kinds in
 * the same order, around the reply that holds it. A step keeps the files its live step changed and
 * its risk mark, which Hermes's stored rows do not hold.
 */
function keptKeys(stored: TurnEntry, turns: readonly HandedTurn[]): TurnEntry {
  const known = new Map<string, Step>();
  for (const { live } of turns)
    for (const group of live.groups)
      if (group.kind === "work")
        for (const step of group.steps) if (step.changes || step.risky) known.set(step.id, step);
  const withLive = (group: TurnGroup): TurnGroup =>
    group.kind === "work" && known.size
      ? {
          ...group,
          steps: group.steps.map((step) => {
            const live = known.get(step.id);
            const changes = step.changes ?? live?.changes;
            return live
              ? { ...step, ...(changes ? { changes } : {}), ...(live.risky ? { risky: true } : {}) }
              : step;
          }),
        }
      : group;
  const mine = stored.groups.filter((group) => KEYED.has(group.kind));
  const keys = new Map<TurnGroup, string>();
  for (const { holder, live } of turns) {
    const theirs = live.groups.filter((group) => KEYED.has(group.kind));
    const at = mine.indexOf(holder);
    // The holder is one of the live turn's texts, the last one where the turn named its row.
    const start = theirs
      .flatMap((group, index) => (group.kind === "text" ? [at - index] : []))
      .findLast((from) => theirs.every((group, index) => group.kind === mine[from + index]?.kind));
    if (start !== undefined)
      theirs.forEach((group, index) => {
        const taken = mine[start + index];
        if (taken) keys.set(taken, group.id);
      });
  }
  const first = turns[0]?.live;
  // A turn that only continues the stored one leaves it the key it already had.
  const begins =
    (stored.startedAt ?? Number.POSITIVE_INFINITY) >= (first?.startedAt ?? 0) - TURN_START_SLACK_MS;
  // The history can be read before the server kept which model wrote the reply.
  const backup = stored.backup ?? turns.findLast(({ live }) => live.backup)?.live.backup;
  const without = stored.without ?? turns.findLast(({ live }) => live.without)?.live.without;
  return {
    ...stored,
    ...(backup ? { backup } : {}),
    ...(without ? { without } : {}),
    id: first && begins ? first.id : stored.id,
    groups: stored.groups.map((group) => {
      const id = keys.get(group);
      return withLive(id ? { ...group, id } : group);
    }),
  };
}

// The history's entries are rebuilt only when the stored items or the turns handed over change, so
// a streaming reply leaves every earlier entry the same object and memoized rows do not draw again.
const historyCache = new WeakMap<
  HistoryItem[],
  { handedOver: ChatState["handedOver"]; entries: TimelineEntry[]; held: Set<TimelineEntry> }
>();
/** The history as entries, and which of them hold a turn that was drawn live here. */
function storedEntries(items: HistoryItem[], handedOver: ChatState["handedOver"]) {
  const cached = historyCache.get(items);
  if (cached?.handedOver === handedOver) return cached;
  const held = new Set<TimelineEntry>();
  const entries = fromHistory(items).map((entry) => {
    if (entry.kind !== "turn") return entry;
    const turns = entry.groups.flatMap((holder): HandedTurn[] => {
      const turn =
        holder.kind === "text" && Object.hasOwn(handedOver, holder.id)
          ? handedOver[holder.id]
          : undefined;
      return turn ? [{ holder, live: fromLive(turn, [], false, {}) }] : [];
    });
    if (turns.length === 0) return entry;
    const kept = keptKeys(entry, turns);
    held.add(kept);
    return kept;
  });
  const stored = { handedOver, entries, held };
  historyCache.set(items, stored);
  return stored;
}

/** A run lands in the chat this close to a stored result of its routine, which is then the same. */
const SAME_RESULT_MS = 3 * 60_000;

const runAt = (run: ListedRun) => run.endedAt ?? run.startedAt;

/**
 * The runs a Bot's chat shows as cards of their own: finished runs of routines that show their
 * results as cards, which Hermes keeps out of the chat. A quiet, skipped or missed run and one in
 * flight stay in the list of runs; a run the chat already holds a result of is not drawn twice.
 */
export function chatRuns(
  runs: readonly ListedRun[],
  entries: readonly TimelineEntry[],
): Extract<TimelineEntry, { kind: "routine" }>[] {
  const stored = entries.filter(
    (entry): entry is Extract<TimelineEntry, { kind: "routine" }> => entry.kind === "routine",
  );
  return runs
    .filter(
      (run) =>
        run.result === "card" && !["quiet", "skipped", "missed", "running"].includes(run.outcome),
    )
    .filter((run) => {
      const at = runAt(run);
      return (
        at !== null &&
        !stored.some(
          (entry) =>
            entry.name === run.routine &&
            entry.at !== null &&
            Math.abs(entry.at - at) <= SAME_RESULT_MS,
        )
      );
    })
    .map((run) => ({
      kind: "routine" as const,
      id: `run-${run.botId}-${run.id}`,
      at: runAt(run),
      name: run.routine,
      text: run.output,
      reviewed: false,
      run,
    }));
}

/**
 * The run each stored routine result came from, when `runs` holds it: the newest run of the same
 * routine that ended near when the result was written.
 */
export function runOfResult(
  entry: Extract<TimelineEntry, { kind: "routine" }>,
  runs: readonly ListedRun[],
): ListedRun | undefined {
  if (entry.run) return entry.run;
  const at = entry.at;
  if (at === null) return undefined;
  return runs.find((run) => {
    const end = runAt(run);
    return run.routine === entry.name && end !== null && Math.abs(end - at) <= SAME_RESULT_MS;
  });
}

/**
 * What a chat screen shows, top to bottom: the stored history, the turn that just ended until the
 * history holds it and the reply being written, each after the messages on their way that were
 * sent before it started, then the messages sent since, with the routine runs `runs` shows as
 * cards at the time each ended, and the file restores `restores` lists at the time each was made.
 * A time header goes before an exchange that follows a pause of an hour or starts a new day, never
 * between a message and its reply.
 */
export function timeline(
  state: ChatState,
  runs: readonly ListedRun[] = [],
  restores: readonly FileRestore[] = [],
): TimelineEntry[] {
  // Hermes stores a turn's steps as they end, so a turn drawn live can be in the history in part
  // (a chat opened mid-turn); that stored copy stays out until the history holds the reply. A reply
  // that holds an ended turn is no such copy, however soon after it the next turn began.
  const liveSince = Math.min(
    ...[...state.earlier, state.settled, state.turn].map(
      (turn) => turn?.startedAt ?? Number.POSITIVE_INFINITY,
    ),
  );
  const stored = storedEntries(state.items, state.handedOver);
  const entries = stored.entries.filter(
    (entry) =>
      entry.kind !== "turn" ||
      entry.startedAt === null ||
      stored.held.has(entry) ||
      entry.startedAt < liveSince - TURN_START_SLACK_MS,
  );
  let waiting = state.pending;
  const draw = (turn: LiveTurn, live: boolean) => {
    entries.push(...waiting.filter((message) => message.at <= turn.startedAt).map(pendingEntry));
    waiting = waiting.filter((message) => message.at > turn.startedAt);
    // Hermes stores what a carried-on turn was told as it starts, so the history may tell it already.
    const told =
      turn.origin === "carry" &&
      entries.some(
        (entry) =>
          entry.kind === "wake" &&
          entry.origin === "carry" &&
          (entry.at ?? 0) >= turn.startedAt - TURN_START_SLACK_MS,
      );
    if (turn.origin && !told)
      entries.push({
        kind: "wake",
        id: `wake-${turn.startedAt}`,
        origin: turn.origin,
        at: turn.startedAt,
        ...(turn.helpers ? { helpers: turn.helpers } : {}),
      });
    entries.push(fromLive(turn, live ? state.asks : [], live, state.connections));
  };
  for (const turn of state.earlier) draw(turn, false);
  if (state.settled) draw(state.settled, false);
  if (state.turn) draw(state.turn, true);
  entries.push(...waiting.map(pendingEntry));
  for (const learned of state.learned) {
    const after = entries.findIndex((entry) => (entryAt(entry) ?? 0) > learned.at);
    entries.splice(after === -1 ? entries.length : after, 0, { kind: "learned", ...learned });
  }
  // Restores and run cards are read beside the history and wait for it, so a chat never opens on
  // them alone.
  for (const restore of state.loaded ? restores : []) {
    const after = entries.findIndex((entry) => (entryAt(entry) ?? 0) > restore.at);
    entries.splice(after === -1 ? entries.length : after, 0, {
      kind: "restore",
      id: `restore-${restore.id}`,
      at: restore.at,
      restore,
    });
  }
  for (const card of state.loaded ? chatRuns(runs, entries) : []) {
    const at = card.at ?? 0;
    let after = entries.findIndex(
      (entry) => entry.kind !== "learned" && (entryAt(entry) ?? 0) > at,
    );
    // A run that ended while the Bot was answering goes after the answer, not between the two.
    if (after > 0 && entries[after]?.kind === "turn" && opensExchange(entries[after - 1]))
      after += 1;
    entries.splice(after === -1 ? entries.length : after, 0, card);
  }

  const out: TimelineEntry[] = [];
  let lastEnd: number | null = null;
  let previous: TimelineEntry | null = null;
  for (const entry of entries) {
    const at = entryAt(entry);
    // A reply belongs with the message before it; only an exchange's start gets a header.
    const starts =
      entry.kind !== "failed" &&
      entry.kind !== "stopped" &&
      (entry.kind !== "turn" || !opensExchange(previous));
    const quiet =
      entry.kind === "compaction" || entry.kind === "learned" || entry.kind === "restore";
    if (starts && !quiet && at !== null && needsTimeHeader(lastEnd, at)) {
      out.push({ kind: "time", id: `time-${entry.id}`, at });
    }
    out.push(withHeard(entry, state));
    lastEnd = entryEnd(entry) ?? lastEnd;
    previous = entry;
  }
  return out;
}

/** An entry with the reactions the chat heard live on its rows, which are newer than its own. */
function withHeard(entry: TimelineEntry, state: ChatState): TimelineEntry {
  const heard = (rowId: number | null | undefined) =>
    rowId == null ? undefined : state.reactions[rowId]?.reactions;
  if (entry.kind === "user") {
    // A message on its way learns its row when the Bot reacts to it.
    const row =
      entry.rowId ?? state.pending.find((message) => message.id === entry.pendingId)?.rowId;
    const reactions = heard(row);
    return reactions ? { ...entry, reactions } : entry;
  }
  if (entry.kind !== "turn" || !entry.groups.some((g) => g.kind === "text" && heard(g.rowId)))
    return entry;
  return {
    ...entry,
    groups: entry.groups.map((group) => {
      const reactions = group.kind === "text" ? heard(group.rowId) : undefined;
      return reactions ? { ...group, reactions } : group;
    }),
  };
}

/** The failure at the end of a chat, which the screen draws as a card after the thread. */
export interface OpenFailure {
  error?: string;
  failure?: TurnFailure;
  /** The person's message the failed turn answered; none when no message began it. */
  asked?: Extract<TimelineEntry, { kind: "user" }>;
}

/**
 * Takes the failure a chat ends with out of its thread: the stored one, or until the history holds
 * it the one the last turn ended with. An earlier failure stays in the thread as a line.
 */
export function splitFailure(
  state: ChatState,
  entries: TimelineEntry[],
): { entries: TimelineEntry[]; failure: OpenFailure | null } {
  if (state.turn) return { entries, failure: null };
  const beside = (entry: TimelineEntry) => entry.kind === "learned" || entry.kind === "restore";
  const last = entries.findLastIndex((entry) => !beside(entry));
  const stored = entries[last];
  const ended = state.ended?.status === "error" ? state.ended : null;
  if (stored?.kind !== "failed" && !ended) return { entries, failure: null };
  // A reply that went on after it stopped still answers the message before both.
  const before = entries.findLast(
    (entry, index) =>
      index <= last &&
      entry.kind !== "failed" &&
      entry.kind !== "turn" &&
      !(entry.kind === "wake" && entry.origin === "carry") &&
      !beside(entry),
  );
  const error = (stored?.kind === "failed" ? stored.error : undefined) ?? ended?.error;
  const failure = (stored?.kind === "failed" ? stored.failure : undefined) ?? ended?.failure;
  return {
    entries: stored?.kind === "failed" ? entries.filter((entry) => entry !== stored) : entries,
    failure: {
      ...(error ? { error } : {}),
      ...(failure ? { failure } : {}),
      ...(before?.kind === "user" ? { asked: before } : {}),
    },
  };
}

/** Whether the reply just stopped is still to be told of; the stored thread tells it from then on. */
export const tellsStop = (
  { ended, turn }: Pick<ChatState, "ended" | "turn">,
  entries: readonly TimelineEntry[],
): boolean =>
  ended?.status === "interrupted" && !ended.quiet && !turn && entries.at(-1)?.kind !== "stopped";

/** Asks open while no turn is drawn as running (a chat opened mid-wait); the screen draws them after the thread. */
export function looseAsks(state: ChatState): Ask[] {
  return state.turn ? [] : state.asks;
}

/**
 * Connection cards no drawn turn holds (one restored when the chat opened, or one whose turn the
 * history replaced) and that still wait for the person; the screen draws them after the thread.
 */
export function looseConnections(state: ChatState): ConnectionOperation[] {
  const held = new Set(
    [state.turn, state.settled, ...state.earlier].flatMap((turn) =>
      (turn?.parts ?? []).flatMap((part) => (part.kind === "connection" ? [part.id] : [])),
    ),
  );
  return Object.values(state.connections).filter(
    (operation) => !held.has(operation.id) && !operation.settled,
  );
}

/** The entry that draws the stored row `rowId` (a message, or a reply it is a paragraph of); -1 when none. */
export function entryOfRow(entries: TimelineEntry[], rowId: number): number {
  return entries.findIndex(
    (entry) =>
      (entry.kind === "user" && entry.rowId === rowId) ||
      (entry.kind === "turn" &&
        entry.groups.some((group) => group.kind === "text" && group.rowId === rowId)),
  );
}

/** The newest stored message of the person, which is the one that can be edited and sent again. */
/** The person reading a chat: `person:<user id>` and their name. */
export interface Reader {
  id: string;
  name: string;
}

/** The reader a signed-in user is in a chat. */
export const readerOf = (user: { id: string; name: string }): Reader => ({
  id: personId(user.id),
  name: user.name,
});

/**
 * Whether another person wrote a message: by its author id when the chat has it, else by the name
 * its label gave. Unknown either way, it counts as the reader's own.
 */
export function bySomeoneElse(author: Author | undefined, reader: Reader | null): boolean {
  if (!author || !reader) return false;
  return author.id !== undefined ? author.id !== reader.id : author.name !== reader.name;
}

export function lastUserRow(entries: TimelineEntry[]): number | null {
  for (let i = entries.length - 1; i >= 0; i--) {
    const entry = entries[i];
    if (entry?.kind === "user" && !entry.pending) return entry.rowId;
  }
  return null;
}
