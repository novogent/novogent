import { memberEventAllowed } from "../company/room-copy-actions";
import type { CompanySource } from "../company/installations";
import { locateProfile } from "../company/profile-dispatch";
import { runRoomCopyAction } from "../company/ability-dispatch";
import { groups, PROFILE_NAME, unlabelled, type BotEvent, type HermesHub } from "@novogent/hermes";
import { z } from "zod";

import { readAuthors, readSharedOne } from "@novogent/auth/shared-conversations";
import type { Database } from "@novogent/db";
import { readHolds, settleHolds } from "../company/group-holds";
import { inOrder, linesIn, newestSaid, withoutHeld } from "../company/group-lines";
import { companyBot, discoverBots } from "../company/identity";
import { toAudience } from "../company/shared";
import { COMPANY_BOT_ID } from "../schemas/bot-id";
import type { ChatEvent, HistoryItem } from "../schemas/chat";
import type {
  Group,
  GroupApproval,
  GroupEvent,
  GroupFile,
  GroupInfo,
  GroupItem,
  GroupsEvent,
  GroupStatus,
} from "../schemas/groups";
import { FileSeal, groupPlace } from "../files/refs";
import { toChatEvent, toHistoryItems } from "./mapping";

// The server's live views of group chats. Hermes pushes `groups.changed` to the main Bot's
// connection when a room's log, tasks or live status move; a view then reads `groups.state` and
// the log after the entries it already holds. A slow poll stays as the backstop Hermes advises.
// A member's live work is read from its own copy of the room, which the server follows on that
// member's connection while its turn runs; the copy id never leaves the server.

const BUSY_POLL_MS = 3_000;
const IDLE_POLL_MS = 20_000;
const CHANGED_DELAY_MS = 150;
/** Entries of the log the roster reads back for a group's last line. */
const TAIL = 30;
/** Things said a group's roster row keeps. */
const RECENT = 4;
/** How long a quiet group's status may be reused for its roster row. */
const STATE_REUSE_MS = 60_000;
const LIST_BUSY_MS = 4_000;
const LIST_IDLE_MS = 30_000;

/** Hermes permits a colon in a member ID but refuses the tilde in a company Bot ID. */
export const roomMemberId = (botId: string): string => botId.replace("~", ":");

/** The Bot a member ID names, whether or not it still sits in the room. */
function memberBotId(memberId: string): string | undefined {
  const id = memberId.replace(":", "~");
  return COMPANY_BOT_ID.test(id) && roomMemberId(id) === memberId ? id : undefined;
}

/** A retired member keeps its own history even after another Bot takes the same profile name. */
export function seatBotId(member: groups.HermesRoom["members"][number]): string | undefined {
  const id = memberBotId(member.member_id);
  if (!id) return;
  if (!PROFILE_NAME.test(member.profile)) return;
  if (member.target && member.target.profile !== member.profile) return;
  return id;
}

/** A new turn must never enter a profile that replaced the member Hermes seated. */
export async function activeMembers(hub: HermesHub, room: groups.HermesRoom): Promise<boolean> {
  const roster = await discoverBots(hub);
  const current = new Map(roster.map((bot) => [bot.botId, bot.profile.name]));
  return (
    room.members.length > 0 &&
    room.members.every((member) => {
      const id = seatBotId(member);
      return (
        member.target?.kind !== "peer" && id !== undefined && current.get(id) === member.profile
      );
    })
  );
}

/** A room's member ids mapped to company Bot ids, those of Bots no longer in it included. */
type BotOf = (memberId: string | null | undefined) => string | undefined;

function botsOf(room: groups.HermesRoom): BotOf {
  const byMember = new Map(room.members.map((member) => [member.member_id, seatBotId(member)]));
  return (memberId) => {
    if (!memberId) return undefined;
    return byMember.has(memberId) ? byMember.get(memberId) : memberBotId(memberId);
  };
}

const ms = (seconds: number) => Math.round(seconds * 1000);

export function toGroupInfo(room: groups.HermesRoom): GroupInfo {
  return {
    id: room.room_id,
    name: room.name,
    members: room.members.flatMap((member) => {
      const botId = seatBotId(member);
      if (!botId) return [];
      return [
        {
          botId,
          handle: member.handle,
          name: member.display_name?.trim() || member.profile,
          ...(member.target?.kind === "peer" ? { elsewhere: true as const } : {}),
        },
      ];
    }),
    createdAt: ms(room.created_at),
  };
}

const userPayload = z.object({
  text: z.string(),
  attachments: z.array(groups.roomFileSchema).nullish(),
});
const seatIds = z.array(z.object({ member_id: z.string() }));
const membersPayload = z.object({ previous_members: seatIds, members: seatIds });
const memberPayload = z.object({
  text: z.string(),
  member_id: z.string(),
  task_id: z.string().nullish(),
  discussion_event_id: z.string().nullish(),
});
const memberRef = z.object({
  member_id: z.string().nullish(),
  error: z.string().nullish(),
  discussion_event_id: z.string().nullish(),
});
const settledPayload = z.object({
  member_id: z.string(),
  discussion_event_id: z.string(),
  task_id: z.string(),
  passed: z.literal(true),
});
const assignmentPayload = z.object({ task_id: z.string() });
const activityPayload = z.object({
  status: z.string(),
  discussion_event_id: z.string().nullish(),
});
const discussionPayload = z.object({ discussion_event_id: z.string() });
const renamedPayload = z.object({ name: z.string() });
const routedPayload = z.object({
  member_ids: z.array(z.string()).nullish(),
  everyone: z.boolean().nullish(),
  fallback: z.boolean().nullish(),
  /** The lead whose own turn picked them; only a lead's hand-off has one. */
  lead_member_id: z.string().nullish(),
});

/** A room's file as the clients name it. */
export const toGroupFile = ({ attachment_id: id, ...file }: groups.RoomFile): GroupFile => ({
  id,
  kind: file.kind,
  name: file.name,
  size: file.size,
  mime: file.mime,
});

/** A reply read from the log, with the room task whose steps its member's copy keeps. */
interface ReadEntry {
  item: GroupItem;
  task: string | null;
}

/** One log entry as the conversation shows it; null for the room's own bookkeeping. */
function readEntry(event: groups.HermesRoomEvent, botOf: BotOf): ReadEntry | null {
  const base = { id: event.event_id, seq: event.seq, at: ms(event.created_at) };
  const note = (fields: Omit<Extract<GroupItem, { kind: "note" }>, "kind" | "id" | "seq" | "at">) =>
    ({ item: { kind: "note", ...base, ...fields }, task: null }) as const;
  switch (event.kind) {
    case "message.user": {
      const payload = userPayload.safeParse(event.payload);
      if (!payload.success) return null;
      const actor = event.actor.id ?? "";
      // Scheduled posts are the person's kind of message, under an actor id only Hermes mints.
      const routine = actor.startsWith("cron:") || actor.startsWith("cron-notice:");
      const files = payload.data.attachments ?? [];
      return {
        item: {
          kind: "said",
          ...base,
          from: routine
            ? { kind: "routine", name: event.actor.display_name?.trim() ?? "" }
            : { kind: "person", id: null, name: "" },
          text: payload.data.text,
          ...(files.length ? { files: files.map(toGroupFile) } : {}),
        },
        task: null,
      };
    }
    case "message.member": {
      const payload = memberPayload.safeParse(event.payload);
      if (!payload.success) return null;
      const botId = botOf(payload.data.member_id);
      if (!botId) return null;
      return {
        item: {
          kind: "reply",
          ...base,
          botId,
          text: payload.data.text,
          discussion: payload.data.discussion_event_id ?? null,
          steps: [],
        },
        task: payload.data.task_id ?? null,
      };
    }
    case "room.stop_requested":
      return note({ note: "stopped" });
    case "room.activity": {
      const payload = activityPayload.safeParse(event.payload);
      if (!payload.success) return null;
      const { status } = payload.data;
      if (status !== "bounded" && status !== "settled") return null;
      return note({
        note: status === "bounded" ? "paused" : "ended",
        ...(payload.data.discussion_event_id
          ? { discussion: payload.data.discussion_event_id }
          : {}),
      });
    }
    case "room.continued": {
      const payload = discussionPayload.safeParse(event.payload);
      return payload.success
        ? note({ note: "continued", discussion: payload.data.discussion_event_id })
        : null;
    }
    case "turn.settled": {
      const payload = settledPayload.safeParse(event.payload);
      const botId = payload.success ? botOf(payload.data.member_id) : undefined;
      if (!payload.success || !botId) return null;
      return note({ note: "passed", botId, discussion: payload.data.discussion_event_id });
    }
    case "turn.failed":
    case "member.unavailable": {
      const payload = memberRef.safeParse(event.payload);
      const botId = payload.success ? botOf(payload.data.member_id) : undefined;
      const detail = payload.success ? payload.data.error?.split("\n")[0]?.trim() : undefined;
      return note({
        note: event.kind === "turn.failed" ? "failed" : "unavailable",
        ...(botId ? { botId } : {}),
        ...(payload.success && payload.data.discussion_event_id
          ? { discussion: payload.data.discussion_event_id }
          : {}),
        ...(detail ? { detail: detail.slice(0, 240) } : {}),
      });
    }
    case "room.renamed": {
      const payload = renamedPayload.safeParse(event.payload);
      return payload.success ? note({ note: "renamed", name: payload.data.name }) : null;
    }
    case "room.members_changed": {
      const payload = membersPayload.safeParse(event.payload);
      if (!payload.success) return null;
      const { previous_members: before, members: after } = payload.data;
      const without = (all: typeof before, others: typeof before) =>
        all.flatMap(({ member_id: id }) =>
          others.some((each) => each.member_id === id) ? [] : (botOf(id) ?? []),
        );
      return note({
        note: "members",
        botIds: without(after, before),
        leftIds: without(before, after),
      });
    }
    case "room.routed":
    case "room.assignment": {
      const payload = routedPayload.safeParse(event.payload);
      if (!payload.success || payload.data.everyone || payload.data.fallback) return null;
      const botIds = (payload.data.member_ids ?? []).flatMap((id) => botOf(id) ?? []);
      // The lead's routing turn says only whom it picked: the note stands in for it, as a reply
      // stands in for the turn that wrote it.
      const lead = payload.data.lead_member_id ? botOf(payload.data.lead_member_id) : undefined;
      return botIds.length > 0
        ? note({ note: "assigned", botIds, ...(lead ? { botId: lead } : {}) })
        : null;
    }
    default:
      return null;
  }
}

/** Who the group is, with who reads it. */
export async function groupInfo(db: Database, room: groups.HermesRoom): Promise<GroupInfo> {
  const shared = await readSharedOne(db, room.room_id);
  return { ...toGroupInfo(room), ...(shared ? { audience: toAudience(shared) } : {}) };
}

/**
 * The entries with each person's message under its writer's name now, and without the label that
 * names them to the Bots. Hermes's log calls every person the user.
 */
async function withAuthors<E extends { item: GroupItem }>(
  db: Database,
  roomId: string,
  entries: readonly E[],
): Promise<E[]> {
  const written = entries.flatMap(({ item }) =>
    item.kind === "said" && item.from.kind === "person" ? [item.id] : [],
  );
  const authors = await readAuthors(db, roomId, written);
  return entries.map((entry) => {
    const { item } = entry;
    const author = authors.get(item.id);
    if (item.kind !== "said" || !author) return entry;
    const { id, name, label, people, before } = author;
    const own = item.text.startsWith(before) ? item.text.slice(before.length) : item.text;
    const from = { kind: "person" as const, id, name };
    const said = { ...item, from, text: unlabelled(own, label) };
    return { ...entry, item: people.length > 0 ? { ...said, people } : said };
  });
}

/** A room's log entries as the conversation's items, with the room tasks of its replies. */
export function readEntries(
  events: groups.HermesRoomEvent[],
  room: groups.HermesRoom,
): ReadEntry[] {
  const botOf = botsOf(room);
  // Hermes books a lead's hand-off as a pass of the lead, right after the hand-off itself.
  const handOffs = new Set(
    events.flatMap((event) => {
      if (event.kind !== "room.assignment") return [];
      const payload = assignmentPayload.safeParse(event.payload);
      return payload.success ? [payload.data.task_id] : [];
    }),
  );
  return events.flatMap((event) => {
    if (event.kind === "turn.settled") {
      const payload = settledPayload.safeParse(event.payload);
      if (payload.success && handOffs.has(payload.data.task_id)) return [];
    }
    return readEntry(event, botOf) ?? [];
  });
}

/**
 * The steps behind each wanted reply, read from its member's copy of the room: the rows after the
 * request Hermes handed the member for that task. A copy that cannot be read gives no steps.
 */
export async function readSteps(
  hub: HermesHub,
  roomId: string,
  entries: ReadEntry[],
  source: CompanySource,
  copies: Map<string, string> = new Map(),
): Promise<Map<string, HistoryItem[]>> {
  const wanted = new Map<string, Set<string>>();
  for (const { item, task } of entries) {
    if (item.kind !== "reply" || !task) continue;
    const tasks = wanted.get(item.botId) ?? new Set<string>();
    tasks.add(task);
    wanted.set(item.botId, tasks);
  }
  const found = new Map<string, HistoryItem[]>();
  await Promise.all(
    [...wanted].map(async ([botId, tasks]) => {
      try {
        const target = await locateProfile(source, botId);
        if (target.kind === "remote") {
          const read = await runRoomCopyAction(source, botId, {
            op: "steps",
            room: roomId,
            tasks: [...tasks],
          });
          if (read.op !== "steps") return;
          for (const turn of read.turns) if (tasks.has(turn.task)) found.set(turn.task, turn.steps);
          return;
        }
        const bot = companyBot(hub, botId);
        const copy = copies.get(botId) ?? (await groups.findMemberCopy(bot, roomId));
        if (!copy) return;
        copies.set(botId, copy);
        for (const turn of await groups.memberTurns(bot, copy)) {
          if (!tasks.has(turn.task)) continue;
          const steps = turn.rows.flatMap(toHistoryItems).filter((item) => item.kind === "step");
          found.set(turn.task, steps);
        }
      } catch {
        // The copy is gone or unreadable: the replies keep their words without steps.
      }
    }),
  );
  return found;
}

/** The replies with the pictures of their steps signed for the group's readers. */
export async function sealSteps(
  source: CompanySource,
  roomId: string,
  items: readonly GroupItem[],
): Promise<GroupItem[]> {
  const seals = new Map<string, Promise<FileSeal>>();
  return Promise.all(
    items.map(async (item) => {
      if (item.kind !== "reply" || !item.steps.some((step) => "image" in step)) return item;
      const seal = seals.get(item.botId) ?? FileSeal.of(source, item.botId, groupPlace(roomId));
      seals.set(item.botId, seal);
      // A Bot that left the company keeps its words here; its files are no longer read.
      const signed = await seal.catch(() => null);
      return {
        ...item,
        steps: signed ? signed.history(item.steps, false) : item.steps.map(withoutImage),
      };
    }),
  );
}

const withoutImage = (item: HistoryItem): HistoryItem => {
  if (item.kind !== "step") return item;
  const { image: _, ...step } = item;
  return step;
};

/** The entries with their replies' steps filled in. */
export function withSteps(entries: ReadEntry[], steps: Map<string, HistoryItem[]>): GroupItem[] {
  return entries.map(({ item, task }) =>
    item.kind === "reply" && task && steps.has(task)
      ? { ...item, steps: steps.get(task) ?? [] }
      : item,
  );
}

const isAnswers = (value: string): value is GroupStatus["settings"]["answers"] =>
  value === "everyone" || value === "lead" || value === "auto";
const isActive = (value: string): value is GroupStatus["activity"][number]["state"] =>
  value === "queued" || value === "running" || value === "stopping";

export function toGroupStatus(state: groups.HermesRoomState): GroupStatus {
  const botOf = botsOf(state.room);
  const driver = state.driver_status;
  const context = state.context;
  const actions = driver?.pending_actions ?? [];
  return {
    working: driver?.working ?? false,
    activity: (driver?.member_activity ?? []).flatMap((row) => {
      const botId = botOf(row.member_id);
      const state = row.status;
      if (!botId || !isActive(state)) return [];
      return [
        {
          botId,
          state,
          ...(row.tool ? { tool: row.tool } : {}),
          ...(row.started_at != null ? { since: ms(row.started_at) } : {}),
        },
      ];
    }),
    approvals: actions.flatMap((action) => {
      const botId = botOf(action.member_id);
      if (action.kind !== "approval" || !action.request_id || !botId) return [];
      return [
        {
          id: action.request_id,
          botId,
          ...(action.approval?.command ? { command: action.approval.command } : {}),
          ...(action.approval?.description ? { description: action.approval.description } : {}),
        },
      ];
    }),
    retries: actions.flatMap((action) =>
      action.kind === "retry" && action.task_id
        ? [{ id: action.task_id, botId: botOf(action.member_id) ?? null }]
        : [],
    ),
    blocked: driver?.blocked ?? false,
    problem: driver?.last_error ?? null,
    maxContinues: driver?.max_continues ?? 0,
    settings: {
      purpose: context?.purpose ?? "",
      notes: context?.notes ?? "",
      answers: context && isAnswers(context.routing) ? context.routing : "everyone",
      lead: botOf(context?.lead_member_id) ?? null,
    },
  };
}

/** Events of a member's copy the room shows: its turn's words, thinking and steps. */

/** What a held turn ends with (`hermes-plugin/group.py`), which is not the member's own. */
const PASSED = /\s*\(pass\)\s*$/i;

interface Follow {
  copy: string | null;
  /** The runtime session the copy's events carry, once the connection follows it. */
  sessionId: string | null;
  pending: Promise<void> | null;
  release: (() => void) | null;
  seal: FileSeal | null;
  /** The member's running turn so far, for a client that joins mid-turn. */
  turn: ChatEvent[];
  /** What it wrote in its newest turn, kept past the end for a turn a person stopped. */
  wrote: string;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * The server's live view of one group: its identity, its status, new entries of its log, the steps
 * behind each reply, and each member's turn while it runs. A new subscriber first receives the
 * identity, the status and the turns running; finished entries are in `groups.history`.
 */
export class GroupLive {
  private readonly listeners = new Set<(event: GroupEvent) => void>();
  private info: GroupInfo | null = null;
  private status: GroupStatus | null = null;
  private cursor = 0;
  private started: Promise<void> | null = null;
  private running: Promise<void> | null = null;
  private again = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private changedTimer: ReturnType<typeof setTimeout> | null = null;
  private releaseOwner: (() => void) | null = null;
  private readonly follows = new Map<string, Follow>();
  private readonly copies = new Map<string, string>();
  private ended = false;

  constructor(
    private readonly hub: HermesHub,
    readonly roomId: string,
    private readonly onEnd: () => void,
    private readonly source: CompanySource,
  ) {}

  /** Reads the room once and starts listening for its changes. Throws when the room is gone. */
  start(): Promise<void> {
    this.started ??= (async () => {
      const state = await groups.roomState(this.hub, this.roomId);
      await this.applyState(state);
      this.cursor = state.room.latest_seq ?? 0;
      this.releaseOwner ??= this.hub.bot(groups.ROOM_OWNER).subscribe((event) => {
        if (event.type === "resync") this.soon();
        if (event.type !== "changed" || event.what !== "groups") return;
        if (!event.roomIds || event.roomIds.includes(this.roomId)) this.soon();
      });
    })().catch((error: unknown) => {
      this.started = null;
      throw error;
    });
    return this.started;
  }

  snapshot(): GroupEvent[] {
    const running = [...this.follows].flatMap(([botId, follow]) =>
      follow.turn.length > 0 ? [botId] : [],
    );
    const out: GroupEvent[] = [{ type: "sync", running }];
    if (this.info) out.push({ type: "group", group: this.info });
    if (this.status) out.push({ type: "status", status: this.status });
    for (const [botId, follow] of this.follows) {
      for (const event of follow.turn) out.push({ type: "member", botId, event });
    }
    return out;
  }

  subscribe(listener: (event: GroupEvent) => void): () => void {
    this.listeners.add(listener);
    this.schedule();
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0 && this.timer) {
        clearTimeout(this.timer);
        this.timer = null;
      }
    };
  }

  /** Shows its viewers items the room's log does not hold. */
  show(items: GroupItem[]): void {
    if (items.length > 0) this.emit({ type: "items", items });
  }

  /**
   * The conversation from the log's entries over `since` and under `end`: each with its writer, the
   * lines that stand beside the log, and without what a person's hold on a member left in it.
   */
  async conversation(
    room: groups.HermesRoom,
    events: groups.HermesRoomEvent[],
    range: { since: number; end: number },
  ): Promise<ReadEntry[]> {
    const { db } = this.source;
    const botOf = botsOf(room);
    await settleHolds(db, this.hub, this.roomId, events, botOf, (botId) =>
      (this.follows.get(botId)?.wrote ?? "").replace(PASSED, "").trim(),
    );
    const read = await withAuthors(db, this.roomId, readEntries(events, room));
    const [kept, lines] = await Promise.all([
      withoutHeld(db, this.roomId, read),
      linesIn(db, this.roomId, range),
    ]);
    return inOrder([...kept, ...lines.map((item) => ({ item, task: null }))]);
  }

  /** Reads the room again now (after the person sent, stopped or answered something). */
  refresh(): Promise<void> {
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = (async () => {
      do {
        this.again = false;
        await this.readOnce();
      } while (this.again && !this.ended);
    })().finally(() => {
      this.running = null;
      this.schedule();
    });
    return this.running;
  }

  private soon(): void {
    if (this.changedTimer || this.ended) return;
    this.changedTimer = setTimeout(() => {
      this.changedTimer = null;
      void this.refresh();
    }, CHANGED_DELAY_MS);
  }

  private schedule(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (this.listeners.size === 0 || this.ended || this.running) return;
    this.timer = setTimeout(
      () => void this.refresh(),
      this.status?.working ? BUSY_POLL_MS : IDLE_POLL_MS,
    );
  }

  private emit(event: GroupEvent): void {
    for (const listener of this.listeners) listener(event);
  }

  private async readOnce(): Promise<void> {
    let state: groups.HermesRoomState;
    try {
      state = await groups.roomState(this.hub, this.roomId);
    } catch (error) {
      if (groups.isRoomGone(error)) this.end();
      return;
    }
    await this.applyState(state);
    const latest = state.room.latest_seq ?? this.cursor;
    while (this.cursor < latest && !this.ended) {
      let page: Awaited<ReturnType<typeof groups.roomLog>>;
      try {
        page = await groups.roomLog(this.hub, this.roomId, this.cursor);
      } catch {
        return;
      }
      if (page.events.length === 0) break;
      const since = this.cursor;
      const cursor = Math.max(since, page.cursor);
      const entries = await this.conversation(state.room, page.events, { since, end: cursor + 1 });
      // Only now, so a page that could not be put together is read again.
      this.cursor = cursor;
      this.show(entries.map((e) => e.item));
      if (entries.some((entry) => entry.task)) void this.sendSteps(entries);
      if (!page.more) break;
    }
  }

  private async sendSteps(entries: ReadEntry[]): Promise<void> {
    const steps = await readSteps(this.hub, this.roomId, entries, this.source, this.copies);
    for (const { item, task } of entries) {
      const found = task ? steps.get(task) : undefined;
      if (item.kind !== "reply" || !found?.length) continue;
      const [signed] = await sealSteps(this.source, this.roomId, [{ ...item, steps: found }]);
      if (signed?.kind === "reply") this.emit({ type: "steps", id: item.id, steps: signed.steps });
    }
  }

  private async applyState(state: groups.HermesRoomState): Promise<void> {
    const info = await groupInfo(this.source.db, state.room);
    if (!same(info, this.info)) {
      this.info = info;
      this.emit({ type: "group", group: info });
    }
    const holds = await readHolds(this.source.db, this.roomId);
    const status = { ...toGroupStatus(state), ...(holds.length > 0 ? { holds } : {}) };
    if (!same(status, this.status)) {
      this.status = status;
      this.emit({ type: "status", status });
    }
    for (const row of status.activity) if (row.state === "running") this.follow(row.botId);
  }

  /** Follows a member's copy of the room on its own connection while its turn runs. */
  private follow(botId: string): void {
    let follow = this.follows.get(botId);
    if (follow && (follow.sessionId || follow.pending)) return;
    if (!follow) {
      follow = {
        copy: null,
        sessionId: null,
        pending: null,
        release: null,
        seal: null,
        turn: [],
        wrote: "",
      };
      this.follows.set(botId, follow);
    }
    const entry = follow;
    entry.pending = (async () => {
      const target = await locateProfile(this.source, botId);
      entry.seal ??= await FileSeal.of(this.source, botId, groupPlace(this.roomId));
      if (this.ended || this.follows.get(botId) !== entry) return;
      if (target.kind === "remote") {
        const lifetime = new AbortController();
        entry.release = () => lifetime.abort();
        try {
          for await (const event of target.home.followChat(
            target.bot,
            null,
            lifetime.signal,
            this.roomId,
          )) {
            if (this.ended || this.follows.get(botId) !== entry || target.home.signal.aborted)
              return;
            this.memberEvent(botId, entry, event);
          }
        } finally {
          lifetime.abort();
          entry.release = null;
          if (entry.turn.length && !this.ended)
            this.memberEvent(botId, entry, { type: "turn.end", status: "interrupted", text: "" });
        }
        return;
      }
      const bot = companyBot(this.hub, botId);
      const copy = this.copies.get(botId) ?? (await groups.findMemberCopy(bot, this.roomId));
      // Hermes makes the copy as the member's first turn starts; the next read finds it.
      if (!copy) return;
      this.copies.set(botId, copy);
      entry.copy = copy;
      entry.release ??= bot.subscribe((event) => this.onMemberEvent(botId, entry, event));
      const opened = await groups.followMemberCopy(bot, copy);
      entry.sessionId = opened.sessionId;
      if (opened.running && entry.turn.length === 0) {
        this.memberEvent(botId, entry, { type: "turn.start", at: Date.now() });
      }
    })()
      .catch(() => undefined)
      .finally(() => {
        entry.pending = null;
      });
  }

  private onMemberEvent(botId: string, follow: Follow, event: BotEvent): void {
    if (event.type === "resync") {
      // The connection came back without the copy attached: follow it again on the next read.
      follow.sessionId = null;
      this.soon();
      return;
    }
    if (!("sessionId" in event) || !event.sessionId) return;
    if (event.sessionId !== follow.sessionId && event.sessionId !== follow.copy) return;
    const out = toChatEvent(event, Date.now());
    if (out && memberEventAllowed(out)) this.memberEvent(botId, follow, out);
  }

  private memberEvent(botId: string, follow: Follow, received: ChatEvent): void {
    const event = follow.seal?.event(received) ?? received;
    if (event.type !== "turn.end" && follow.turn.length === 0) follow.wrote = "";
    if (event.type === "text") follow.wrote += event.text;
    if (event.type === "turn.start") {
      follow.turn = [event];
    } else if (event.type === "turn.end") {
      follow.turn = [];
    } else {
      if (follow.turn.length === 0) {
        // Followed after its turn began: the turn opens here.
        const start: ChatEvent = { type: "turn.start", at: Date.now() };
        follow.turn = [start];
        this.emit({ type: "member", botId, event: start });
      }
      const last = follow.turn.at(-1);
      if (last && (event.type === "text" || event.type === "reasoning") && last.type === event.type)
        follow.turn[follow.turn.length - 1] = { type: event.type, text: last.text + event.text };
      else follow.turn.push(event);
    }
    this.emit({ type: "member", botId, event });
  }

  private end(): void {
    if (this.ended) return;
    this.ended = true;
    this.emit({ type: "gone" });
    if (this.timer) clearTimeout(this.timer);
    if (this.changedTimer) clearTimeout(this.changedTimer);
    this.releaseOwner?.();
    for (const follow of this.follows.values()) follow.release?.();
    this.follows.clear();
    this.onEnd();
  }

  /** The group was deleted from here: tell its viewers and let it go. */
  close(): void {
    this.end();
  }
}

interface Cached {
  seq: number;
  recent: GroupItem[];
  lastAt: number | null;
  working: boolean;
  approvals: GroupApproval[];
  stateAt: number;
}

/**
 * The groups for the roster: each with its members, its newest things said and whether it works or
 * waits for the person. A group's log tail and status are read again only when it moved, while it
 * works or waits, and once a minute otherwise.
 */
export class GroupsWatch {
  private readonly listeners = new Set<(event: GroupsEvent) => void>();
  private latest: GroupsEvent = { status: "ready", groups: [] };
  private first: Promise<void> | null = null;
  private readonly cache = new Map<string, Cached>();
  private running: Promise<void> | null = null;
  private again = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private changedTimer: ReturnType<typeof setTimeout> | null = null;
  private releaseOwner: (() => void) | null = null;

  constructor(
    private readonly hub: HermesHub,
    private readonly db: Database,
  ) {}

  current(): GroupsEvent {
    return this.latest;
  }

  /** Resolves once the groups were read the first time. */
  ready(): Promise<void> {
    this.first ??= this.refresh();
    return this.first;
  }

  subscribe(listener: (event: GroupsEvent) => void): () => void {
    this.listeners.add(listener);
    this.releaseOwner ??= this.hub.bot(groups.ROOM_OWNER).subscribe((event) => {
      if ((event.type === "changed" && event.what === "groups") || event.type === "resync")
        this.soon();
    });
    this.schedule();
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size > 0) return;
      if (this.timer) clearTimeout(this.timer);
      this.timer = null;
    };
  }

  refresh(): Promise<void> {
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = (async () => {
      do {
        this.again = false;
        await this.readOnce();
      } while (this.again);
    })().finally(() => {
      this.running = null;
      this.schedule();
    });
    return this.running;
  }

  private soon(): void {
    if (this.changedTimer) return;
    this.changedTimer = setTimeout(() => {
      this.changedTimer = null;
      void this.refresh();
    }, CHANGED_DELAY_MS * 2);
  }

  private schedule(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (this.listeners.size === 0 || this.running) return;
    const busy = this.latest.groups.some((group) => group.working);
    this.timer = setTimeout(() => void this.refresh(), busy ? LIST_BUSY_MS : LIST_IDLE_MS);
  }

  private async readOnce(): Promise<void> {
    let rooms: groups.HermesRoom[];
    let driver: boolean;
    try {
      [rooms, driver] = await Promise.all([
        groups.listRooms(this.hub),
        groups.roomCapabilities(this.hub).then((caps) => caps.driver),
      ]);
    } catch {
      this.publish({ ...this.latest, status: "unreachable" });
      return;
    }
    const now = Date.now();
    const listed = await Promise.all(rooms.map((room) => this.readRoom(room, now)));
    for (const id of this.cache.keys())
      if (!rooms.some((room) => room.room_id === id)) this.cache.delete(id);
    listed.sort((a, b) => b.at - a.at);
    this.publish({ status: driver ? "ready" : "unavailable", groups: listed });
  }

  private async readRoom(room: groups.HermesRoom, now: number): Promise<Group> {
    const seq = room.latest_seq ?? 0;
    const before = this.cache.get(room.room_id);
    const moved = !before || before.seq !== seq;
    let { recent, lastAt, working, approvals, stateAt } = before ?? {
      recent: [] as GroupItem[],
      lastAt: null as number | null,
      working: false,
      approvals: [] as GroupApproval[],
      stateAt: 0,
    };
    if (moved) {
      try {
        const page = await groups.roomLog(this.hub, room.room_id, seq - TAIL, TAIL);
        const said = (await withAuthors(this.db, room.room_id, readEntries(page.events, room)))
          .map((entry) => entry.item)
          .filter((item) => item.kind === "said" || item.kind === "reply");
        recent = said.slice(-RECENT);
        lastAt = said.at(-1)?.at ?? lastAt;
      } catch {
        // The tail could not be read now; the row keeps what it had.
      }
    }
    if (moved || working || approvals.length > 0 || now - stateAt > STATE_REUSE_MS) {
      try {
        const status = toGroupStatus(await groups.roomState(this.hub, room.room_id));
        ({ working, approvals } = status);
        stateAt = now;
      } catch {
        // Kept from the last read.
      }
    }
    this.cache.set(room.room_id, { seq, recent, lastAt, working, approvals, stateAt });
    const info = await groupInfo(this.db, room);
    // Said among people, these move nothing in the log.
    const among = (await newestSaid(this.db, room.room_id, RECENT)).map((item) => ({ item }));
    const newest = inOrder([...recent.map((item) => ({ item })), ...among])
      .slice(-RECENT)
      .map(({ item }) => item);
    const at = Math.max(lastAt ?? info.createdAt, among.at(-1)?.item.at ?? 0);
    const waiting = approvals.length > 0;
    const group = { ...info, at, seq, working, waiting, recent: newest };
    return waiting ? { ...group, approvals } : group;
  }

  private publish(event: GroupsEvent): void {
    if (same(event, this.latest)) return;
    this.latest = event;
    for (const listener of this.listeners) listener(event);
  }
}

const lives = new WeakMap<HermesHub, Map<string, GroupLive>>();
const watches = new WeakMap<HermesHub, GroupsWatch>();

/** The live view of a group, made on first use and kept until the group is gone. */
export function groupLive(hub: HermesHub, roomId: string, source: CompanySource): GroupLive {
  let byRoom = lives.get(hub);
  if (!byRoom) {
    byRoom = new Map();
    lives.set(hub, byRoom);
  }
  const rooms = byRoom;
  let live = rooms.get(roomId);
  if (!live) {
    live = new GroupLive(hub, roomId, () => rooms.delete(roomId), source);
    rooms.set(roomId, live);
  }
  return live;
}

/** The groups list the roster follows, one per hub. */
export function groupsWatch(hub: HermesHub, db: Database): GroupsWatch {
  let watch = watches.get(hub);
  if (!watch) {
    watch = new GroupsWatch(hub, db);
    watches.set(hub, watch);
  }
  return watch;
}
