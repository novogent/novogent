import type { HistoryItem } from "@novogent/api/schemas/chat";
import type {
  GroupEvent,
  GroupFile,
  GroupHistory,
  GroupInfo,
  GroupItem,
  GroupStatus,
  NamedPerson,
} from "@novogent/api/schemas/groups";

import {
  chatReducer,
  initialChatState,
  type ChatState,
  type LiveTurn,
  type Step,
} from "../chat.ts";
import { timeline, type TimelineEntry, type TurnGroup } from "../chat/timeline.ts";
import { needsTimeHeader } from "../chat/times.ts";
import type { MemberLive } from "./lines.ts";
import { visibleText } from "./lines.ts";
import { toNames, type Mentionable } from "./mentions.ts";

/** A file of a message on its way, as this device shows it. */
export interface PendingGroupFile {
  name: string;
  size: number;
  /** An address of the picture on this device. */
  preview?: string;
}

/** A message the person sent that the group's log does not show yet. */
export interface PendingGroupMessage {
  id: string;
  /** As the person wrote it, with names. */
  text: string;
  files?: readonly PendingGroupFile[];
  at: number;
  state: "sending" | "failed";
  /** Held because other people read the group now than when it was written. */
  audienceChanged?: true;
  /** Its id in the conversation, once the server took it. */
  itemId?: string;
}

export interface RoomState {
  group: GroupInfo | null;
  /** The conversation read so far, oldest first by `seq`. */
  items: GroupItem[];
  /** Reads the page before `items`; null once the start is loaded. */
  before: number | null;
  loaded: boolean;
  status: GroupStatus | null;
  /** Each member's turn as it happens, kept by the chat reducer every Bot Chat uses. */
  live: Record<string, ChatState>;
  /**
   * The steps a reply showed while its member worked, kept with the reply once it lands until the
   * member's own copy is read, so nothing on screen redraws in between.
   */
  carried: Record<string, Step[]>;
  pending: PendingGroupMessage[];
  /** The person asked the round to stop and it has not stopped yet. */
  stopping: boolean;
  /** The group was deleted. */
  gone: boolean;
}

export const initialRoomState: RoomState = {
  group: null,
  items: [],
  before: null,
  loaded: false,
  status: null,
  live: {},
  carried: {},
  pending: [],
  stopping: false,
  gone: false,
};

export type RoomAction =
  | { type: "history"; page: GroupHistory }
  | { type: "older"; page: GroupHistory }
  | { type: "event"; event: GroupEvent; at: number }
  | { type: "sent"; id: string; text: string; files?: readonly PendingGroupFile[]; at: number }
  | { type: "accepted"; id: string; itemId: string }
  | { type: "sendFailed"; id: string; audienceChanged?: true }
  | { type: "withdraw"; id: string }
  | { type: "stopping" };

/** A finished member turn that no reply took over within this long is let go (a pass, a stop). */
const SETTLED_KEEP_MS = 20_000;

function mergeItems(held: GroupItem[], incoming: GroupItem[]): GroupItem[] {
  if (incoming.length === 0) return held;
  const byId = new Map(held.map((item) => [item.id, item]));
  for (const item of incoming) byId.set(item.id, item);
  // What people said to each other stands under the log's entry it came after, whose `seq` it has.
  return [...byId.values()].sort((a, b) => a.seq - b.seq || a.at - b.at);
}

/** The steps of a live turn in the order they ran. */
function stepsOf(turn: LiveTurn): Step[] {
  return turn.parts.flatMap((part) => {
    const step = part.kind === "step" ? turn.steps[part.id] : undefined;
    return step ? [step] : [];
  });
}

const spoke = (turn: LiveTurn) =>
  turn.parts.some((part) => part.kind === "text" && visibleText(part.text));

function dropSettled(chat: ChatState): ChatState {
  return chat.settled ? { ...chat, settled: null, earlier: [] } : chat;
}

/** Items landed: replies take over their members' finished turns, and the person's sends are shown. */
function land(state: RoomState, incoming: GroupItem[]): RoomState {
  const items = mergeItems(state.items, incoming);
  let { live, carried } = state;
  for (const item of incoming) {
    // A turn goes on when somebody quiets its Bot or lets it speak again.
    const ends =
      item.kind === "reply" ||
      (item.kind === "note" && item.note !== "quieted" && item.note !== "unquieted");
    const botId = ends ? item.botId : undefined;
    const chat = botId ? live[botId] : undefined;
    if (!botId || !chat) continue;
    // The reply can land before its turn's end reaches here; a turn that began later is the next one.
    const running = chat.turn && chat.turn.startedAt <= item.at ? chat.turn : null;
    const turn = running ?? chat.settled;
    if (!turn) continue;
    if (item.kind === "reply" && item.steps.length === 0) {
      const steps = stepsOf(turn);
      if (steps.length > 0) carried = { ...carried, [item.id]: steps };
    }
    live = { ...live, [botId]: { ...dropSettled(chat), ...(running ? { turn: null } : {}) } };
  }
  const shown = new Set(items.map((item) => item.id));
  const pending = state.pending.filter(
    (message) => message.itemId === undefined || !shown.has(message.itemId),
  );
  const stopped = incoming.some((item) => item.kind === "note" && item.note === "stopped");
  return {
    ...state,
    items,
    live,
    carried,
    pending: pending.length === state.pending.length ? state.pending : pending,
    stopping: stopped ? false : state.stopping,
  };
}

function applyEvent(state: RoomState, event: GroupEvent, at: number): RoomState {
  switch (event.type) {
    case "group":
      return { ...state, group: event.group };
    case "items":
      return land(state, event.items);
    case "steps": {
      const { [event.id]: _carried, ...carried } = state.carried;
      return {
        ...state,
        carried,
        items: state.items.map((item) =>
          item.id === event.id && item.kind === "reply" ? { ...item, steps: event.steps } : item,
        ),
      };
    }
    case "status": {
      const active = new Set(event.status.activity.map((row) => row.botId));
      let live = state.live;
      for (const [botId, chat] of Object.entries(live)) {
        const ended = chat.settled?.endedAt;
        if (!active.has(botId) && ended !== undefined && at - ended > SETTLED_KEEP_MS)
          live = { ...live, [botId]: dropSettled(chat) };
      }
      return {
        ...state,
        status: event.status,
        live,
        stopping: event.status.working ? state.stopping : false,
      };
    }
    case "member": {
      let chat = chatReducer(state.live[event.botId] ?? initialChatState, {
        type: "event",
        event: event.event,
        at,
      });
      // A turn that ended saying nothing was a pass: nothing of it stays on screen.
      if (event.event.type === "turn.end" && chat.settled && !spoke(chat.settled))
        chat = dropSettled(chat);
      return { ...state, live: { ...state.live, [event.botId]: chat } };
    }
    case "sync": {
      // Each member's chat drops what no longer holds; a turn that ended out of sight and said
      // nothing was a pass, and its reply, if it spoke, landed with the history read before this.
      const running = new Set(event.running);
      const live = Object.fromEntries(
        Object.entries(state.live).map(([botId, chat]) => {
          const synced = chatReducer(chat, {
            type: "event",
            event: { type: "sync", running: running.has(botId) },
            at,
          });
          return [botId, synced.settled && !spoke(synced.settled) ? dropSettled(synced) : synced];
        }),
      );
      return { ...state, live };
    }
    case "gone":
      return { ...state, gone: true };
  }
}

/** Pure reducer shared by every client: pages of the log and live events become what a group shows. */
export function roomReducer(state: RoomState, action: RoomAction): RoomState {
  switch (action.type) {
    case "history":
      return {
        ...land({ ...state, group: action.page.group }, action.page.items),
        before: state.loaded ? state.before : action.page.before,
        loaded: true,
      };
    case "older":
      return {
        ...state,
        items: mergeItems(state.items, action.page.items),
        before: action.page.before,
      };
    case "event":
      return applyEvent(state, action.event, action.at);
    case "sent":
      return {
        ...state,
        pending: [
          ...state.pending,
          {
            id: action.id,
            text: action.text,
            at: action.at,
            state: "sending",
            ...(action.files?.length ? { files: action.files } : {}),
          },
        ],
      };
    case "accepted": {
      const pending = state.pending.map((message) =>
        message.id === action.id ? { ...message, itemId: action.itemId } : message,
      );
      const shown = state.items.some((item) => item.id === action.itemId);
      return { ...state, pending: shown ? pending.filter((m) => m.id !== action.id) : pending };
    }
    case "sendFailed":
      return {
        ...state,
        pending: state.pending.map((message) =>
          message.id === action.id
            ? {
                ...message,
                state: "failed",
                ...(action.audienceChanged ? { audienceChanged: true as const } : {}),
              }
            : message,
        ),
      };
    case "withdraw":
      return { ...state, pending: state.pending.filter((message) => message.id !== action.id) };
    case "stopping":
      return { ...state, stopping: true };
  }
}

type TurnEntry = Extract<TimelineEntry, { kind: "turn" }>;
type NoteItem = Extract<GroupItem, { kind: "note" }>;

/** One line of a group's conversation, top to bottom. */
export type RoomEntry =
  | { kind: "time"; id: string; at: number }
  | {
      kind: "person";
      id: string;
      /** Who wrote it; null for the reader's own message on its way or in a group of their own. */
      from: { id: string; name: string } | null;
      text: string;
      /** The message in the log and its files, which `groups.file` reads by both. */
      files?: { messageId: string; list: readonly GroupFile[] };
      pendingFiles?: readonly PendingGroupFile[];
      /** The people it names, by the word it names them with. */
      people?: readonly NamedPerson[];
      /** It asked no Bot. */
      unasked?: true;
      /** The Bot whose running turn it was said into. */
      joined?: string;
      at: number;
      pending?: PendingGroupMessage["state"];
      pendingId?: string;
      audienceChanged?: true;
    }
  | { kind: "routine"; id: string; name: string; text: string; at: number }
  /** One speaker's run of replies: it opens with the speaker's face and name. */
  | { kind: "section"; id: string; botId: string; turns: TurnEntry[]; live: boolean }
  /** `count`: for a paused round, the replies its members gave before the pause. */
  | { kind: "note"; id: string; note: NoteItem; count?: number };

const turnCache = new WeakMap<
  GroupItem,
  { members: readonly Mentionable[]; turn: TurnEntry | null }
>();

/** A stored reply as a turn of its speaker: its steps as a work line, then its words. */
function replyTurn(
  item: Extract<GroupItem, { kind: "reply" }>,
  members: readonly Mentionable[],
): TurnEntry | null {
  const known = turnCache.get(item);
  if (known && known.members === members) return known.turn;
  const text = toNames(visibleText(item.text), members);
  const message: HistoryItem = {
    kind: "message",
    id: item.id,
    rowId: null,
    role: "assistant",
    text,
    at: item.at / 1000,
  };
  const turn = text
    ? (timeline({ ...initialChatState, items: [...item.steps, message] }).find(
        (entry): entry is TurnEntry => entry.kind === "turn",
      ) ?? null)
    : null;
  turnCache.set(item, { members, turn });
  return turn;
}

/** The reply's turn with the steps it showed live, while its member's copy is not read yet. */
function withCarried(turn: TurnEntry, steps: Step[] | undefined): TurnEntry {
  if (!steps?.length || turn.groups.some((group) => group.kind === "work")) return turn;
  const work: TurnGroup = {
    kind: "work",
    id: `work-${turn.id}`,
    steps,
    reasoning: "",
    live: false,
    images: steps.flatMap((step) => (step.image ? [step.image] : [])),
  };
  return { ...turn, groups: [work, ...turn.groups] };
}

/** A member's running or just-finished turns, with passes hidden and mentions by name. */
function liveTurns(chat: ChatState, members: readonly Mentionable[]): TurnEntry[] {
  if (!chat.turn && !chat.settled) return [];
  return timeline({ ...chat, items: [], pending: [] }).flatMap((entry) => {
    if (entry.kind !== "turn") return [];
    const groups = entry.groups.flatMap((group): TurnGroup[] => {
      if (group.kind !== "text") return [group];
      const text = visibleText(group.text);
      return text ? [{ ...group, text: toNames(group.text, members) }] : [];
    });
    if (!entry.live && !groups.some((group) => group.kind === "text")) return [];
    // A member still on its way to a pass shows only that it is thinking.
    if (entry.live && groups.length === 0)
      groups.push({
        kind: "work",
        id: `work-${entry.id}`,
        steps: [],
        reasoning: "",
        live: true,
        images: [],
      });
    return [{ ...entry, groups }];
  });
}

/**
 * What a group screen shows, top to bottom: time headers, the person's messages, routine posts,
 * each speaker's section of replies, the group's own notes, the messages on their way, and each
 * member's turn while it runs. A speaker's replies in a row share one section.
 */
export function roomTimeline(state: RoomState, members: readonly Mentionable[]): RoomEntry[] {
  const out: RoomEntry[] = [];
  let lastEnd: number | null = null;
  const stamp = (id: string, at: number) => {
    if (needsTimeHeader(lastEnd, at)) out.push({ kind: "time", id: `time-${id}`, at });
    lastEnd = at;
  };
  const addTurn = (botId: string, turn: TurnEntry) => {
    const last = out.at(-1);
    if (last?.kind === "section" && last.botId === botId) {
      last.turns.push(turn);
      last.live ||= turn.live;
    } else {
      stamp(turn.id, turn.startedAt ?? turn.endedAt ?? Date.now());
      out.push({
        kind: "section",
        id: `section-${turn.id}`,
        botId,
        turns: [turn],
        live: turn.live,
      });
    }
    lastEnd = turn.endedAt ?? turn.startedAt ?? lastEnd;
  };

  for (const item of state.items) {
    switch (item.kind) {
      case "said":
        stamp(item.id, item.at);
        out.push(
          item.from.kind === "routine"
            ? { kind: "routine", id: item.id, name: item.from.name, text: item.text, at: item.at }
            : {
                kind: "person",
                id: item.id,
                from: item.from.id === null ? null : { id: item.from.id, name: item.from.name },
                text: toNames(item.text, members, item.people),
                ...(item.people ? { people: item.people } : {}),
                ...(item.unasked ? { unasked: item.unasked } : {}),
                ...(item.joined ? { joined: item.joined } : {}),
                ...(item.files ? { files: { messageId: item.id, list: item.files } } : {}),
                at: item.at,
              },
        );
        break;
      case "reply": {
        const turn = replyTurn(item, members);
        if (turn) addTurn(item.botId, withCarried(turn, state.carried[item.id]));
        break;
      }
      case "note": {
        // `roomRows` draws what these say.
        if (item.note === "continued" || item.note === "passed" || item.note === "ended") break;
        const discussion = item.note === "paused" ? item.discussion : undefined;
        const count = discussion
          ? state.items.filter((each) => each.kind === "reply" && each.discussion === discussion)
              .length
          : undefined;
        out.push({
          kind: "note",
          id: item.id,
          note: item,
          ...(count !== undefined ? { count } : {}),
        });
        break;
      }
    }
  }
  for (const message of state.pending) {
    stamp(message.id, message.at);
    out.push({
      kind: "person",
      id: `pending-${message.id}`,
      from: null,
      text: message.text,
      ...(message.files ? { pendingFiles: message.files } : {}),
      at: message.at,
      pending: message.state,
      pendingId: message.id,
      ...(message.audienceChanged ? { audienceChanged: true as const } : {}),
    });
  }
  const running = Object.entries(state.live)
    .flatMap(([botId, chat]) => liveTurns(chat, members).map((turn) => ({ botId, turn })))
    .sort((a, b) => (a.turn.startedAt ?? 0) - (b.turn.startedAt ?? 0));
  for (const { botId, turn } of running) addTurn(botId, turn);
  return out;
}

/** What each member is doing live, for the header's line and the faces. */
export function membersLive(state: RoomState): MemberLive[] {
  return Object.entries(state.live).flatMap(([botId, chat]) => {
    const turn = chat.turn;
    if (!turn) return [];
    const step = Object.values(turn.steps)
      .reverse()
      .find((each) => each.status === "running");
    return [
      {
        botId,
        ...(step
          ? {
              step: {
                tool: step.tool,
                ...(step.args ? { args: step.args } : {}),
                ...(step.label ? { label: step.label } : {}),
              },
            }
          : {}),
        writing: spoke(turn),
      },
    ];
  });
}

/** A member's face in the group: waiting for an OK, working, thinking, or at rest. */
export function memberFace(
  state: RoomState,
  botId: string,
): "idle" | "thinking" | "working" | "waiting" {
  if (state.status?.approvals.some((approval) => approval.botId === botId)) return "waiting";
  const turn = state.live[botId]?.turn;
  if (turn && (spoke(turn) || Object.values(turn.steps).some((step) => step.status === "running")))
    return "working";
  if (turn || state.status?.activity.some((row) => row.botId === botId && row.state === "running"))
    return "thinking";
  return "idle";
}
