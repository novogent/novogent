import { sectionCatalog } from "../company/filing";
import { botIdOf, discoverBots } from "../company/identity";
import type { BoundProfile } from "../company/bindings";
import {
  activeSessions,
  groups as hermesGroups,
  isFailureNotice,
  readRosterProfile,
  ROOM_SOURCE,
  routines as hermesRoutines,
  sectionList,
  sectionPlacement,
  type ActiveSession,
  type BotEvent,
  type HermesHub,
  type RosterProfile,
  type Topic,
} from "@novogent/hermes";

import { nameToTake, toBot } from "../bot-record";
import { readBoard } from "../company/board";
import { takeProfileName } from "../company/profile-name";
import { reviewOf } from "../company/reports";
import type { BoardCard } from "../schemas/board";
import type { ReviewKind } from "../schemas/reports";
import type { Ask, ChatEvent } from "../schemas/chat";
import type {
  RosterActivity,
  RosterBot,
  RosterLive,
  RosterWork,
  Section,
  SharedRoster as Roster,
  SharedRosterBot,
} from "../schemas/roster";
import { connectionLive } from "./bot-live";

/** How often the Bots' live sessions are read while something runs, and while all rest. */
const BUSY_POLL_MS = 2_500;
const IDLE_POLL_MS = 12_000;
/** The Bot list and each Bot's own row are read again at least this often. */
const LIST_EVERY_MS = 15_000;
const PROFILE_EVERY_MS = 30_000;
/** A task worker that wrote within this window counts as at work (Hermes's workers beat every ≤60 s). */
const WORKER_FRESH_MS = 90_000;
/** One gateway call may not hold a cycle up longer than this. */
const CALL_TIMEOUT_MS = 15_000;
/** The first listing may wait for Hermes's gateway to start. */
const LIST_TIMEOUT_MS = 90_000;
const EMIT_DELAY_MS = 100;
/** A Bot's profile is renamed after its name once it rested this long; a refused try waits longer. */
const RENAME_REST_MS = 3_000;
const RENAME_AGAIN_MS = 300_000;
/** A running turn with no word for this long, while Hermes lists the Bot Chat at rest, is over. */
const QUIET_TURN_MS = 20_000;
/**
 * A change is read after this pause, so a reply's end and the `sessions.changed` it causes are read
 * once. Hermes already sends `sessions.changed` at most every 2 s; a longer pause only delays faces.
 */
const CHANGED_DELAY_MS = 120;
/** How long a Bot deleted here stays off the list: Hermes's gateway rescans profiles every 30 s. */
const GONE_MS = 60_000;
/** A routine run may be listed before Hermes marks its job as running; its name is asked again. */
const ROUTINE_NAME_TRIES = 4;
/** While a Bot works on a task, the board's running cards are read again at most this often. */
const BOARD_EVERY_MS = 10_000;

interface LiveState {
  running: boolean;
  /** When the live view last said anything (ms). */
  heardAt: number;
  steps: Map<string, { tool: string; label?: string; app?: string }>;
  /** The helpers still at work, which may outlive the reply that sent them. */
  helpers: Set<string>;
  writing: boolean;
  asks: Map<string, Ask>;
  ended: RosterLive["ended"];
  /** When this server last saw a reply in the Bot Chat start (ms); 0 before any. */
  startedAt: number;
  /** When this server last saw a reply in the Bot Chat end (ms); 0 before any. */
  endedAt: number;
  /** `endedAt` when a person stopped that reply; 0 when it ended by itself. */
  stoppedAt: number;
}

/** A conversation the roster follows: the Bot Chat, or one person's own main conversation. */
interface Lane {
  /** Its session; null for the Bot Chat. */
  session: string | null;
  /**
   * The newest reply end that a stored chat read begun after it confirms (ms): until then the
   * chat's preview is the previous reply, and its time must not move without its text.
   */
  movedAt: number;
  /** The chat's newest message as the last stored read at rest showed it (see `readAtRest`). */
  last: RosterBot["last"];
  live: LiveState;
  liveStarted: boolean;
}

interface Entry {
  id: string;
  listed: BoundProfile;
  profile: RosterProfile | null;
  /** When the stored chats were asked for (ms). */
  readAt: number;
  chat: Lane;
  people: Map<string, Lane>;
  stale: boolean;
  /** When the stored chat was last said to have changed (ms); a read asked before it is stale. */
  staleAt: number;
  sessions: ActiveSession[];
  reachable: boolean;
  /** Its profile is being renamed, or may be tried again from then on (ms). */
  renaming: boolean;
  renameAt: number;
  release: (() => void)[];
}

const lanesOf = (entry: Entry): Lane[] => [entry.chat, ...entry.people.values()];

/** Whether `row` is the live session of the lane. */
const isLane = (lane: Lane, row: ActiveSession): boolean =>
  lane.session === null ? row.botChat : row.id === lane.session;

const freshLive = (): LiveState => ({
  running: false,
  heardAt: 0,
  steps: new Map(),
  helpers: new Set(),
  writing: false,
  asks: new Map(),
  ended: null,
  startedAt: 0,
  endedAt: 0,
  stoppedAt: 0,
});

const freshLane = (session: string | null): Lane => ({
  session,
  movedAt: 0,
  last: null,
  live: freshLive(),
  liveStarted: false,
});

/** How long after a stop is seen Hermes may still stamp the chat with what it stores of the reply. */
const STOP_STORED_MS = 5_000;

/**
 * A chat's newest message, stamped by Hermes at `stamped`; `movedAt` is the last reply seen ending.
 * Hermes's agents write the stamp at most once a minute, so a short reply soon after other activity
 * leaves it behind: a reply seen ending counts.
 */
function newest(
  text: string,
  stamped: number,
  movedAt: number,
  stoppedAt: number,
): NonNullable<RosterBot["last"]> {
  const stopped = stoppedAt > 0 && stamped <= stoppedAt + STOP_STORED_MS;
  const failed = isFailureNotice(text);
  return {
    text: failed ? "" : text,
    at: Math.max(stamped, movedAt),
    ...(stopped ? { stopped } : {}),
    ...(failed ? { failed } : {}),
  };
}

/** The Bot Chat's newest message and when the chat last moved (ms); null before any message. */
export function lastOf(
  chat:
    | {
        preview?: string | null;
        last_active?: number | null;
        started_at?: number | null;
        message_count?: number | null;
      }
    | null
    | undefined,
  movedAt: number,
  stoppedAt = 0,
): RosterBot["last"] {
  if (!chat || (chat.message_count ?? 0) === 0) return null;
  const stamped = Math.round((chat.last_active ?? chat.started_at ?? 0) * 1000);
  return newest(chat.preview ?? "", stamped, movedAt, stoppedAt);
}

/**
 * Whether a stored chat read asked at `askedAt` shows the Bot Chat at rest. Hermes's newest message
 * counts the person's too, so a read asked during a reply, or before its start or end reached this
 * server, can hold the person's own words; the Bot keeps its last resting message until a later read.
 */
export function readAtRest(
  live: { running: boolean; startedAt: number; endedAt: number },
  askedAt: number,
): boolean {
  return !live.running && live.startedAt <= askedAt && live.endedAt <= askedAt;
}

type Worker = { title?: string | null; last_active?: number | null };

/** Whether a Bot's newest task worker run wrote recently enough to count as at work. */
const atWork = (worker: Worker | null | undefined, now: number) => {
  const worked = worker?.last_active;
  return Boolean(worked && now - worked * 1000 < WORKER_FRESH_MS);
};

/** The routine a run belongs to: its name and, for one of Novogent's reviews, which review. */
interface RunRoutine {
  name: string;
  review: ReviewKind | null;
}

/**
 * A Bot's work outside its Bot Chat, from the sessions Hermes runs for it and its newest task worker
 * run with the board card it runs, waiting runs first. The Bot Chat and people's own main
 * conversations are the live views' (see `liveOf`).
 */
export function workOf(input: {
  sessions: readonly ActiveSession[];
  worker: Worker | null | undefined;
  /** The board's running cards on this Bot, as far as they are known. */
  cards: readonly Pick<BoardCard, "id" | "title" | "progress">[];
  /** The routine of each run, by its session id, as far as it is known. */
  routines: ReadonlyMap<string, RunRoutine>;
  now: number;
}): RosterWork[] {
  const work: RosterWork[] = [];
  for (const session of input.sessions) {
    if (session.status === "idle" || session.botChat || session.personChat) continue;
    const waiting = session.status === "waiting";
    // A topic may carry the same title, and this name decides who reads the work's own.
    const groupId =
      session.source === ROOM_SOURCE ? hermesGroups.roomOfMemberCopy(session.title) : null;
    if (session.source === "cron") {
      const routine = input.routines.get(session.id);
      work.push({
        kind: "routine",
        title: routine?.name ?? null,
        review: routine?.review ?? null,
        groupId: null,
        source: null,
        waiting,
      });
    } else if (groupId) {
      work.push({ kind: "group", title: null, groupId, source: null, waiting });
    } else {
      work.push({
        kind: "chat",
        title: session.title,
        groupId: null,
        source: session.source,
        waiting,
        session: session.id,
      });
    }
  }
  if (atWork(input.worker, input.now)) {
    const title = input.worker?.title?.trim() || null;
    // The worker's run is titled after its card; a Bot with one running card works on that one.
    const card =
      input.cards.find((each) => each.title.trim() === title) ??
      (input.cards.length === 1 ? input.cards[0] : undefined);
    work.push({
      kind: "task",
      title: card?.title ?? title,
      groupId: null,
      source: null,
      waiting: false,
      card: card ? { id: card.id, title: card.title, progress: card.progress } : null,
    });
  }
  return work.sort((a, b) => Number(b.waiting) - Number(a.waiting));
}

export function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Hermes did not answer within ${ms} ms`)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/**
 * The server's live view of every Bot for the roster. It combines what the Bot Chats' live views
 * hold (turns, steps, asks) with what Hermes lists as running (`session.active_list`, for routine
 * runs, tasks and chats in other apps) and each Bot's own `profiles.list` row (its last message,
 * when its Bot Chat moved, its section). The Bot Chat's live view wins over the polled list.
 */
export class RosterWatch {
  private readonly entries = new Map<string, Entry>();
  private readonly listeners = new Set<(roster: Roster) => void>();
  private status: Roster["status"] = "loading";
  private canSort = true;
  private listedAt = 0;
  private endings = 0;
  private failures = 0;
  private running = false;
  private cycling = false;
  private again = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private emitTimer: ReturnType<typeof setTimeout> | null = null;
  private changedTimer: ReturnType<typeof setTimeout> | null = null;
  private lastSent = "";
  /** Routine names by run session id, and how often each unnamed run was looked up. */
  private readonly routines = new Map<string, RunRoutine>();
  private readonly routineTries = new Map<string, number>();
  private readonly naming = new Set<string>();
  /** Bots deleted here, by the time Hermes is trusted to list them truly again. */
  private readonly gone = new Map<string, number>();
  /** The board's running cards as last read, and when (ms). */
  private runningCards: BoardCard[] = [];
  private boardReadAt = 0;

  constructor(
    private readonly hub: HermesHub,
    private readonly companion?: {
      discover(): Promise<BoundProfile[]>;
      owner(name: string, at: number | null): string | undefined;
      signal: AbortSignal;
    },
  ) {}

  /** The roster as it stands. */
  current(): Roster {
    const bots = [...this.entries.values()].map((entry) => this.toRosterBot(entry));
    return {
      status: this.status,
      bots,
      sections: this.sections(),
      canSort: this.canSort,
    };
  }

  /** Receives the roster on every change while subscribed; polling runs while anyone is. */
  subscribe(listener: (roster: Roster) => void): () => void {
    this.listeners.add(listener);
    if (!this.running) {
      this.running = true;
      void this.cycle();
    }
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size > 0) return;
      this.running = false;
      if (this.timer) clearTimeout(this.timer);
      this.timer = null;
      if (this.changedTimer) clearTimeout(this.changedTimer);
      this.changedTimer = null;
      if (this.companion) {
        if (this.emitTimer) clearTimeout(this.emitTimer);
        for (const entry of this.entries.values()) for (const release of entry.release) release();
        this.entries.clear();
      }
    };
  }

  /** Reads the Bot list and every Bot again now. */
  async refresh(): Promise<void> {
    this.listedAt = 0;
    const now = Date.now();
    for (const entry of this.entries.values()) {
      entry.stale = true;
      entry.staleAt = now;
    }
    await this.cycle();
  }

  /**
   * Takes a deleted Bot off the roster now. Hermes keeps listing a deleted profile until its
   * gateway's next rescan, so the list is not trusted for this Bot for a while.
   */
  forget(id: string): void {
    this.gone.set(id, Date.now() + GONE_MS);
    const entry = this.entries.get(id);
    if (entry) {
      for (const release of entry.release) release();
      this.entries.delete(id);
    }
    this.emitSoon();
  }

  /** Shows a Bot made here at once, a deleted one's name taken again included. */
  created(id: string): Promise<void> {
    this.gone.delete(id);
    return this.refresh();
  }

  /** The Bot's name once its own row is read; the main list alone may carry only the profile name. */
  nameOf(id: string): string | null {
    const entry = this.entries.get(id);
    return entry?.profile ? toBot({ ...entry.listed, profile: entry.profile }).name : null;
  }

  disableSorting() {
    this.canSort = false;
    this.emitSoon();
  }

  // ── Reading ───────────────────────────────────────────────────────────────

  private async cycle(): Promise<void> {
    if (this.cycling) {
      this.again = true;
      return;
    }
    this.cycling = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    try {
      const now = Date.now();
      if (now - this.listedAt >= LIST_EVERY_MS || this.status !== "ready") await this.relist();
      if (this.status !== "unreachable") {
        await Promise.all([...this.entries.values()].map((entry) => this.poll(entry, now)));
        this.nameRoutines();
        await this.readRunningCards(now);
      }
    } finally {
      this.cycling = false;
      this.emitSoon();
      if (this.again) {
        this.again = false;
        void this.cycle();
      } else {
        this.schedule();
      }
    }
  }

  private schedule(): void {
    if (!this.running) return;
    const busy = [...this.entries.values()].some(
      (entry) =>
        lanesOf(entry).some(({ live }) => live.running) ||
        entry.sessions.some((s) => s.status !== "idle"),
    );
    // While Hermes does not answer, each try waits longer, up to the idle pace.
    const delay =
      this.status === "ready"
        ? busy
          ? BUSY_POLL_MS
          : IDLE_POLL_MS
        : Math.min(IDLE_POLL_MS, BUSY_POLL_MS * 2 ** Math.min(this.failures, 3));
    this.timer = setTimeout(() => void this.cycle(), delay);
  }

  private async relist(): Promise<void> {
    let rows: BoundProfile[];
    try {
      rows = await withTimeout(
        this.companion?.discover() ?? discoverBots(this.hub),
        LIST_TIMEOUT_MS,
      );
      if (this.companion?.signal.aborted) return;
    } catch {
      this.status = "unreachable";
      this.failures += 1;
      for (const entry of this.entries.values()) entry.reachable = false;
      return;
    }
    this.status = "ready";
    this.failures = 0;
    this.listedAt = Date.now();
    for (const [id, until] of this.gone) if (until <= this.listedAt) this.gone.delete(id);
    rows = rows.filter((row) => !this.gone.has(row.botId));
    const ids = new Set(rows.map((row) => row.botId));
    for (const [id, entry] of this.entries) {
      if (ids.has(id)) continue;
      for (const release of entry.release) release();
      this.entries.delete(id);
    }
    for (const row of rows) {
      const known = this.entries.get(row.botId);
      if (known && known.listed.bindingId === row.bindingId) {
        known.listed = row;
        continue;
      }
      if (known) for (const release of known.release) release();
      const entry: Entry = {
        id: row.botId,
        listed: row,
        // A renamed Bot keeps what the list showed until its own row is read.
        profile: known?.profile ?? null,
        readAt: 0,
        chat: { ...freshLane(null), last: known?.chat.last ?? null },
        people: new Map(),
        stale: true,
        staleAt: 0,
        sessions: [],
        reachable: true,
        renaming: false,
        renameAt: 0,
        release: [],
      };
      this.entries.set(row.botId, entry);
      entry.release.push(
        this.hub.bot(row.profile.name).subscribe((event) => {
          if (event.type === "changed" && event.what === "sessions") this.changed(entry);
          // A topic's turn is followed from the list of running sessions, so it is read at once.
          if (event.type === "turn.start" && !this.inLane(entry, event)) this.changed(entry);
        }),
      );
    }
  }

  /** Whether the event is of a chat the roster follows itself. */
  private inLane(entry: Entry, event: BotEvent): boolean {
    const bot = this.hub.bot(entry.listed.profile.name);
    return lanesOf(entry).some(({ session }) => bot.belongsTo(event, session));
  }

  private async poll(entry: Entry, now: number): Promise<void> {
    if (entry.renaming) return;
    const reread = entry.stale || now - entry.readAt >= PROFILE_EVERY_MS;
    try {
      const bot = this.hub.bot(entry.listed.profile.name);
      const [sessions, stored] = await Promise.all([
        withTimeout(activeSessions(bot), CALL_TIMEOUT_MS),
        reread
          ? withTimeout(Promise.all([readRosterProfile(bot), bot.personChats()]), CALL_TIMEOUT_MS)
          : Promise.resolve(undefined),
      ]);
      entry.sessions = sessions;
      if (stored) this.keep(entry, ...stored, now);
      // A turn whose end never reached the live view (a dropped connection) is over once Hermes
      // lists the chat at rest and nothing was heard for a while.
      for (const lane of lanesOf(entry)) {
        const chat = sessions.find((session) => isLane(lane, session));
        const { live } = lane;
        if (
          live.running &&
          (!chat || chat.status === "idle") &&
          now - live.heardAt > QUIET_TURN_MS
        ) {
          live.running = false;
          live.steps.clear();
          live.writing = false;
        }
      }
      entry.reachable = true;
      for (const lane of lanesOf(entry)) this.startLive(entry, lane);
      if (entry.profile && nameToTake(entry.profile) && now >= entry.renameAt)
        void this.takeName(entry);
    } catch {
      entry.reachable = false;
    }
  }

  private atRest(entry: Entry): boolean {
    return (
      this.entries.get(entry.id) === entry &&
      !atWork(entry.profile?.worker_session, Date.now()) &&
      entry.sessions.every((session) => session.status === "idle") &&
      lanesOf(entry).every(({ live }) => !live.running && !live.asks.size && !live.helpers.size)
    );
  }

  /** Gives a Bot that named itself in chat the profile name that goes with it, between its turns. */
  private async takeName(entry: Entry): Promise<void> {
    if (!this.atRest(entry)) return;
    entry.renameAt = Number.POSITIVE_INFINITY;
    const profile = entry.listed.profile.name;
    let renamed = false;
    try {
      await new Promise((resolve) => setTimeout(resolve, RENAME_REST_MS));
      const bot = this.hub.bot(profile);
      entry.sessions = await activeSessions(bot);
      const { running, queued } = await bot.queueState();
      if (running || queued.length || !this.atRest(entry)) {
        entry.renameAt = 0;
        return;
      }
      renamed = await takeProfileName(this.hub, profile, () => {
        entry.renaming = this.atRest(entry);
        return entry.renaming;
      });
    } catch (error) {
      // @allow-console: nobody asked for this rename, so the server log is where its failure shows.
      console.error(`The profile ${profile} keeps its name for now:`, error);
    } finally {
      // The entry of a renamed Bot is replaced by the next listing, and its old name leads nowhere.
      entry.renaming = renamed;
      if (entry.renameAt) entry.renameAt = Date.now() + RENAME_AGAIN_MS;
    }
    if (renamed) await this.refresh();
  }

  /**
   * Hermes lists a routine run without a title; its routine is found once per run, in the
   * background, and the roster is sent again when the name arrives. Finished runs are forgotten.
   */
  private nameRoutines(): void {
    const running = new Map<string, { botId: string; sessionId: string }>();
    for (const entry of this.entries.values()) {
      for (const session of entry.sessions) {
        if (session.source === "cron" && session.status !== "idle")
          running.set(`${entry.id}/${session.id}`, { botId: entry.id, sessionId: session.id });
      }
    }
    for (const id of [...this.routines.keys(), ...this.routineTries.keys()]) {
      if (running.has(id)) continue;
      this.routines.delete(id);
      this.routineTries.delete(id);
    }
    for (const [key, { botId, sessionId }] of running) {
      const tries = this.routineTries.get(key) ?? 0;
      if (this.routines.has(key) || this.naming.has(key)) continue;
      if (tries >= ROUTINE_NAME_TRIES) continue;
      this.naming.add(key);
      this.routineTries.set(key, tries + 1);
      const profile = this.entries.get(botId)?.listed.profile.name;
      if (!profile) continue;
      new hermesRoutines.HermesRoutines(this.hub.api)
        .routineOfRun(profile, sessionId)
        .then(
          (job) => {
            const name = job ? hermesRoutines.routineName(job) : "";
            if (!name || !this.routineTries.has(key)) return;
            this.routines.set(key, { name, review: job ? reviewOf(job) : null });
            this.emitSoon();
          },
          () => undefined,
        )
        .finally(() => this.naming.delete(key));
    }
  }

  /**
   * The board's running cards, for the task each Bot's worker runs and its progress: read while a
   * Bot works on a task, at most every {@link BOARD_EVERY_MS}. A failed read keeps the last cards.
   */
  private async readRunningCards(now: number): Promise<void> {
    const working = [...this.entries.values()].some((entry) =>
      atWork(entry.profile?.worker_session, now),
    );
    if (!working) {
      this.runningCards = [];
      this.boardReadAt = 0;
      return;
    }
    if (now - this.boardReadAt < BOARD_EVERY_MS) return;
    this.boardReadAt = now;
    try {
      const board = await withTimeout(readBoard(this.hub, this.companion?.owner), CALL_TIMEOUT_MS);
      this.runningCards = board.columns.find((column) => column.status === "running")?.cards ?? [];
    } catch {
      // The board out of reach leaves the cards as last read; the next read tries again.
    }
  }

  /**
   * A Bot Chat that exists is followed through its live view, as the chat screen follows it, and a
   * person's own conversation once Hermes runs it: following opens a session, and most rest.
   */
  private startLive(entry: Entry, lane: Lane): void {
    const there =
      lane.session === null
        ? Boolean(entry.profile?.canonical_session)
        : entry.sessions.some((session) => isLane(lane, session));
    if (lane.liveStarted || !there || this.entries.get(entry.id) !== entry) return;
    lane.liveStarted = true;
    const live = connectionLive(this.hub, this.hub.bot(entry.listed.profile.name), lane.session);
    live.start().then(
      () => {
        if (this.entries.get(entry.id) !== entry) return;
        entry.release.push(live.subscribe((event) => this.onLive(entry, lane, event)));
        for (const event of live.snapshot()) this.onLive(entry, lane, event, true);
        this.emitSoon();
      },
      () => {
        lane.liveStarted = false;
      },
    );
  }

  private onLive(entry: Entry, { live }: Lane, event: ChatEvent, replay = false): void {
    live.heardAt = Date.now();
    switch (event.type) {
      case "turn.start":
        live.running = true;
        if (!replay) live.startedAt = Date.now();
        live.steps.clear();
        live.writing = false;
        break;
      // Words and steps count only inside a turn: a late delta after its end must not revive it.
      case "reasoning":
        if (!live.running) return;
        live.writing = false;
        break;
      case "text":
        if (!live.running) return;
        live.writing = true;
        break;
      case "step.start":
        if (!live.running) return;
        live.steps.set(event.id, {
          tool: event.tool,
          ...(event.label ? { label: event.label } : {}),
          ...(event.app ? { app: event.app } : {}),
        });
        break;
      case "step.end":
        live.steps.delete(event.id);
        break;
      case "helper":
        // One that waits for a limit to end does no work until Hermes continues it.
        if (
          event.resumes === undefined &&
          (event.status === "queued" || event.status === "running")
        )
          live.helpers.add(event.id);
        else live.helpers.delete(event.id);
        break;
      case "ask.open":
        live.asks.set(event.ask.id, event.ask);
        break;
      case "ask.close":
        live.asks.delete(event.id);
        break;
      case "turn.end":
        live.running = false;
        live.steps.clear();
        live.writing = false;
        // A stopped reply takes its questions with it, as the chat shows it.
        if (event.status === "interrupted") live.asks.clear();
        this.endings += 1;
        live.ended = { status: event.status, seq: this.endings };
        if (!replay) {
          live.endedAt = Date.now();
          live.stoppedAt = event.status === "interrupted" ? live.endedAt : 0;
        }
        // The newest message and the time the chat moved come from the stored chat.
        this.changed(entry);
        break;
      default:
        return;
    }
    if (!replay) this.emitSoon();
  }

  private changed(entry: Entry): void {
    entry.stale = true;
    entry.staleAt = Date.now();
    if (!this.running || this.changedTimer) return;
    this.changedTimer = setTimeout(() => {
      this.changedTimer = null;
      void this.cycle();
    }, CHANGED_DELAY_MS);
  }

  private emitSoon(): void {
    if (this.emitTimer || this.companion?.signal.aborted) return;
    this.emitTimer = setTimeout(() => {
      this.emitTimer = null;
      const roster = this.current();
      const serialized = JSON.stringify(roster);
      if (serialized === this.lastSent) return;
      this.lastSent = serialized;
      for (const listener of this.listeners) listener(roster);
    }, EMIT_DELAY_MS);
  }

  private toRosterBot(entry: Entry): SharedRosterBot {
    const profile = entry.profile;
    const placement = sectionPlacement(profile ?? entry.listed.profile);
    return {
      bot: toBot({ ...entry.listed, profile: profile ?? entry.listed.profile }),
      live: this.liveOf(entry, entry.chat),
      elsewhere: this.elsewhereOf(entry),
      last: entry.chat.last,
      people: [...entry.people].map(([session, lane]) => ({
        session,
        live: this.liveOf(entry, lane),
        last: lane.last,
        followed: lane.liveStarted,
      })),
      sectionId: placement?.id ?? null,
      reachable: entry.reachable && this.status !== "unreachable",
    };
  }

  private liveOf(entry: Entry, lane: Lane): RosterLive {
    const { live } = lane;
    let activity: RosterActivity | null = null;
    // A chat not followed live yet is known only from Hermes's list: running, nothing more.
    if (!lane.liveStarted && entry.sessions.some((s) => isLane(lane, s) && s.status !== "idle")) {
      return { running: true, activity: null, asks: [], ended: live.ended };
    }
    const helpers = live.helpers.size
      ? ({ kind: "helpers", count: live.helpers.size } as const)
      : null;
    if (live.running) {
      const step = [...live.steps.values()].at(-1);
      activity = step
        ? { kind: "step", ...step }
        : helpers
          ? helpers
          : live.writing
            ? { kind: "writing" }
            : { kind: "thinking" };
    }
    return {
      running: live.running || helpers !== null,
      activity: activity ?? helpers,
      asks: [...live.asks.values()],
      ended: live.ended,
    };
  }

  private elsewhereOf(entry: Entry): RosterBot["elsewhere"] {
    return workOf({
      sessions: entry.sessions,
      worker: entry.profile?.worker_session,
      cards: this.runningCards.filter((card) => card.botId === entry.id),
      routines: new Map(
        entry.sessions.flatMap(({ id }) => {
          const run = this.routines.get(`${entry.id}/${id}`);
          return run ? [[id, run] as const] : [];
        }),
      ),
      now: Date.now(),
    });
  }

  /**
   * Sections in order: Novogent's list on the main profile, then any section only its Bots know of
   * (made in another app). A section takes the name its Bots carry when they all agree on one.
   */
  private sections(): Section[] {
    const stored = this.companion
      ? []
      : sectionList(this.entries.get(botIdOf(this.hub, "default"))?.profile ?? null);
    return sectionCatalog(
      stored,
      [...this.entries.values()].map((entry) =>
        sectionPlacement(entry.profile ?? entry.listed.profile),
      ),
    );
  }

  /**
   * A stored chat read begun after a reply was seen ending carries that reply, so its end counts.
   * A stop does not: Hermes may store nothing of that reply, and the older one would look new.
   */
  private keep(
    entry: Entry,
    profile: Entry["profile"],
    people: readonly Topic[],
    askedAt: number,
  ): void {
    const first = entry.readAt === 0;
    entry.profile = profile;
    entry.readAt = askedAt;
    entry.stale = entry.staleAt > askedAt;
    const moved = (lane: Lane) => {
      const { endedAt, stoppedAt } = lane.live;
      if (endedAt <= askedAt && !stoppedAt) lane.movedAt = Math.max(lane.movedAt, endedAt);
      return lane.movedAt;
    };
    const { chat } = entry;
    const at = moved(chat);
    if (first || readAtRest(chat.live, askedAt))
      chat.last = lastOf(profile?.canonical_session, at, chat.live.stoppedAt);
    const listed = new Set(people.map(({ id }) => id));
    for (const id of entry.people.keys()) if (!listed.has(id)) entry.people.delete(id);
    for (const row of people) {
      const known = entry.people.get(row.id);
      const lane = known ?? freshLane(row.id);
      entry.people.set(row.id, lane);
      const movedAt = moved(lane);
      if (known && !readAtRest(lane.live, askedAt)) continue;
      lane.last =
        row.messages === 0
          ? null
          : {
              ...newest(
                row.lastReply ?? (row.failed ? "" : row.preview) ?? "",
                row.at ?? 0,
                movedAt,
                lane.live.stoppedAt,
              ),
              ...(row.failed ? { failed: true as const } : {}),
            };
    }
  }
}

const watches = new WeakMap<HermesHub, RosterWatch>();

/** The roster's live view for this Hermes, created on first use and kept for the hub's lifetime. */
export function rosterWatch(hub: HermesHub): RosterWatch {
  let watch = watches.get(hub);
  if (!watch) {
    watch = new RosterWatch(hub);
    watches.set(hub, watch);
  }
  return watch;
}
