import { botIdOf, companyBot, discoverBots, profileName } from "../company/identity";
import type { BoundProfile } from "../company/bindings";
import {
  activeSessions,
  groups as hermesGroups,
  placementRecords,
  profiles,
  ProfileWritesUnavailable,
  readRosterProfile,
  routines as hermesRoutines,
  sectionList,
  sectionListRecords,
  sectionPlacement,
  type ActiveSession,
  type HermesHub,
  type RosterProfile,
  type SectionRef,
} from "@novogent/hermes";

import { toBot } from "../bot-record";
import { readBoard } from "../company/board";
import { reviewOf } from "../company/reports";
import type { BoardCard } from "../schemas/board";
import type { ReviewKind } from "../schemas/reports";
import type { Ask, ChatEvent } from "../schemas/chat";
import type {
  Roster,
  RosterActivity,
  RosterBot,
  RosterLive,
  RosterWork,
  Section,
  SectionUndo,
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
  helpers: Map<string, boolean>;
  writing: boolean;
  asks: Map<string, Ask>;
  ended: RosterLive["ended"];
  /** When this server last saw a reply in the Bot Chat start (ms); 0 before any. */
  startedAt: number;
  /** When this server last saw a reply in the Bot Chat end (ms); 0 before any. */
  endedAt: number;
}

interface Entry {
  id: string;
  listed: BoundProfile;
  profile: RosterProfile | null;
  /** When the stored chat in `profile` was asked for (ms). */
  readAt: number;
  /**
   * The newest reply end that a stored chat read begun after it confirms (ms): until then the
   * chat's preview is the previous reply, and its time must not move without its text.
   */
  movedAt: number;
  /** The chat's newest message as the last stored read at rest showed it (see `readAtRest`). */
  last: RosterBot["last"];
  stale: boolean;
  /** When the stored chat was last said to have changed (ms); a read asked before it is stale. */
  staleAt: number;
  sessions: ActiveSession[];
  reachable: boolean;
  live: LiveState;
  liveStarted: boolean;
  release: (() => void)[];
}

const freshLive = (): LiveState => ({
  running: false,
  heardAt: 0,
  steps: new Map(),
  helpers: new Map(),
  writing: false,
  asks: new Map(),
  ended: null,
  startedAt: 0,
  endedAt: 0,
});

/**
 * The Bot Chat's newest message and when the chat last moved (ms); null before any message.
 * Hermes's `last_active` is the session's activity stamp, which its agents write at most once a
 * minute, so a short reply soon after other activity leaves it behind: a reply seen ending counts.
 */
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
): RosterBot["last"] {
  if (!chat || (chat.message_count ?? 0) === 0) return null;
  const stamped = Math.round((chat.last_active ?? chat.started_at ?? 0) * 1000);
  return { text: chat.preview ?? "", at: Math.max(stamped, movedAt) };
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
 * run with the board card it runs, waiting runs first. The Bot Chat itself is the live view's (see
 * `liveOf`).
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
    if (session.status === "idle" || session.botChat) continue;
    const waiting = session.status === "waiting";
    const groupId = hermesGroups.roomOfMemberCopy(session.title);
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

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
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
  private writes: Promise<unknown> = Promise.resolve();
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

  /** The ids of the Bots on the roster, for searches across them. */
  botIds(): string[] {
    return [...this.entries.keys()];
  }

  // ── Sections ──────────────────────────────────────────────────────────────

  /** A new section at the end of the list, with these Bots filed on it. */
  createSection(name: string, botIds: string[]): Promise<Section> {
    const section: SectionRef = { id: newSectionId(), name };
    return this.write([botIdOf(this.hub, "default"), ...botIds], async () => {
      await this.writeList((list) => [...list.filter((s) => s.id !== section.id), section]);
      await this.place(botIds, section);
      return section;
    });
  }

  /** A new name; the members carry it too, so other apps see the rename. */
  renameSection(id: string, name: string): Promise<void> {
    const members = this.membersOf(id);
    return this.write([botIdOf(this.hub, "default"), ...members], async () => {
      await this.writeList((list) => list.map((s) => (s.id === id ? { id, name } : s)));
      await this.place(members, { id, name });
    });
  }

  /** The section goes and its Bots go back to the top of the roster. Returns what undoes it. */
  deleteSection(id: string): Promise<SectionUndo | null> {
    const list = this.sections();
    const index = list.findIndex((s) => s.id === id);
    const section = list[index];
    if (!section) return Promise.resolve(null);
    const members = this.membersOf(id);
    return this.write([botIdOf(this.hub, "default"), ...members], async () => {
      await this.writeList((now) => now.filter((s) => s.id !== id));
      await this.place(members, null);
      return { section, index, botIds: members };
    });
  }

  /** Puts a deleted section back where it was, with the Bots not filed elsewhere since. */
  restoreSection(undo: SectionUndo): Promise<void> {
    const free = undo.botIds.filter((id) => {
      const entry = this.entries.get(id);
      return entry && !(entry.profile && sectionPlacement(entry.profile));
    });
    return this.write([botIdOf(this.hub, "default"), ...undo.botIds], async () => {
      await this.writeList((now) => {
        const next = now.filter((s) => s.id !== undo.section.id);
        next.splice(Math.min(undo.index, next.length), 0, undo.section);
        return next;
      });
      await this.place(free, undo.section);
    });
  }

  /** Files Bots on a section, or takes them off any (null). Returns false for an unknown section. */
  async fileBots(botIds: string[], sectionId: string | null): Promise<boolean> {
    const section = sectionId ? this.sections().find((s) => s.id === sectionId) : null;
    if (sectionId && !section) return false;
    const moving = botIds.filter((id) => {
      const entry = this.entries.get(id);
      return (
        entry &&
        (entry.profile ? (sectionPlacement(entry.profile)?.id ?? null) : null) !== sectionId
      );
    });
    await this.write([botIdOf(this.hub, "default"), ...botIds], async () => {
      // A section another app made joins Novogent's list once something is filed here.
      const stored = sectionList(this.entries.get(botIdOf(this.hub, "default"))?.profile ?? null);
      if (section && !stored.some((s) => s.id === section.id)) {
        await this.writeList((list) =>
          list.some((s) => s.id === section.id) ? list : [...list, section],
        );
      }
      await this.place(moving, section ?? null);
    });
    return true;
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
      (entry) => entry.live.running || entry.sessions.some((s) => s.status !== "idle"),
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
        profile: null,
        readAt: 0,
        movedAt: 0,
        last: null,
        stale: true,
        staleAt: 0,
        sessions: [],
        reachable: true,
        live: freshLive(),
        liveStarted: false,
        release: [],
      };
      this.entries.set(row.botId, entry);
      entry.release.push(
        this.hub.bot(row.profile.name).subscribe((event) => {
          if (event.type === "changed" && event.what === "sessions") this.changed(entry);
        }),
      );
    }
  }

  private async poll(entry: Entry, now: number): Promise<void> {
    const reread = entry.stale || now - entry.readAt >= PROFILE_EVERY_MS;
    try {
      const bot = this.hub.bot(entry.listed.profile.name);
      const [sessions, profile] = await Promise.all([
        withTimeout(activeSessions(bot), CALL_TIMEOUT_MS),
        reread ? withTimeout(readRosterProfile(bot), CALL_TIMEOUT_MS) : Promise.resolve(undefined),
      ]);
      entry.sessions = sessions;
      // A turn whose end never reached the live view (a dropped connection) is over once Hermes
      // lists the Bot Chat at rest and nothing was heard for a while.
      const chat = sessions.find((session) => session.botChat);
      if (
        entry.live.running &&
        (!chat || chat.status === "idle") &&
        now - entry.live.heardAt > QUIET_TURN_MS
      ) {
        entry.live.running = false;
        entry.live.steps.clear();
        entry.live.writing = false;
      }
      if (profile !== undefined) this.keep(entry, profile, now);
      entry.reachable = true;
      this.startLive(entry);
    } catch {
      entry.reachable = false;
    }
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

  /** A Bot whose Bot Chat exists is followed through its live view, as the chat screen follows it. */
  private startLive(entry: Entry): void {
    if (
      entry.liveStarted ||
      !entry.profile?.canonical_session ||
      this.entries.get(entry.id) !== entry
    )
      return;
    entry.liveStarted = true;
    const live = connectionLive(this.hub, this.hub.bot(entry.listed.profile.name));
    live.start().then(
      () => {
        if (this.entries.get(entry.id) !== entry) return;
        entry.release.push(live.subscribe((event) => this.onLive(entry, event)));
        for (const event of live.snapshot()) this.onLive(entry, event, true);
        this.emitSoon();
      },
      () => {
        entry.liveStarted = false;
      },
    );
  }

  private onLive(entry: Entry, event: ChatEvent, replay = false): void {
    const live = entry.live;
    live.heardAt = Date.now();
    switch (event.type) {
      case "turn.start":
        live.running = true;
        if (!replay) live.startedAt = Date.now();
        live.steps.clear();
        live.helpers.clear();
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
        live.helpers.set(event.id, event.status === "queued" || event.status === "running");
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
        live.helpers.clear();
        live.writing = false;
        // A stopped reply takes its questions with it, as the chat shows it.
        if (event.status === "interrupted") live.asks.clear();
        this.endings += 1;
        live.ended = { status: event.status, seq: this.endings };
        if (!replay) live.endedAt = Date.now();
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

  private toRosterBot(entry: Entry): RosterBot {
    const profile = entry.profile;
    const placement = sectionPlacement(profile ?? entry.listed.profile);
    return {
      bot: toBot({ ...entry.listed, profile: profile ?? entry.listed.profile }),
      live: this.liveOf(entry),
      elsewhere: this.elsewhereOf(entry),
      last: entry.last,
      sectionId: placement?.id ?? null,
      reachable: entry.reachable && this.status !== "unreachable",
    };
  }

  private liveOf(entry: Entry): RosterLive {
    const live = entry.live;
    let activity: RosterActivity | null = null;
    // A Bot Chat not followed live yet is known only from Hermes's list: running, nothing more.
    if (!entry.liveStarted && entry.sessions.some((s) => s.botChat && s.status !== "idle")) {
      return { running: true, activity: null, asks: [], ended: live.ended };
    }
    if (live.running) {
      const step = [...live.steps.values()].at(-1);
      const helpers = [...live.helpers.values()].filter(Boolean).length;
      activity = step
        ? { kind: "step", ...step }
        : helpers > 0
          ? { kind: "helpers", count: helpers }
          : live.writing
            ? { kind: "writing" }
            : { kind: "thinking" };
    }
    return { running: live.running, activity, asks: [...live.asks.values()], ended: live.ended };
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
  private sections(
    stored = this.companion
      ? []
      : sectionList(this.entries.get(botIdOf(this.hub, "default"))?.profile ?? null),
  ): Section[] {
    const names = new Map<string, Set<string>>();
    for (const entry of this.entries.values()) {
      const placement = entry.profile ? sectionPlacement(entry.profile) : null;
      if (!placement?.name) continue;
      names.set(placement.id, (names.get(placement.id) ?? new Set()).add(placement.name));
    }
    const agreed = (id: string) => {
      const set = names.get(id);
      return set?.size === 1 ? [...set][0] : undefined;
    };
    const list = stored.map((s) => ({ id: s.id, name: agreed(s.id) ?? s.name }));
    const listed = new Set(list.map((s) => s.id));
    for (const [id, set] of names) {
      const name = [...set][0];
      if (!listed.has(id) && name && /^[A-Za-z0-9_-]{1,64}$/.test(id)) list.push({ id, name });
    }
    return list;
  }

  private membersOf(sectionId: string): string[] {
    return [...this.entries.values()]
      .filter((entry) => entry.profile && sectionPlacement(entry.profile)?.id === sectionId)
      .map((entry) => entry.id);
  }

  // ── Writing ───────────────────────────────────────────────────────────────

  /** Runs section writes one at a time, then reads the touched profiles again and sends the roster. */
  private write<T>(touched: string[], run: () => Promise<T>): Promise<T> {
    const next = this.writes.then(async () => {
      await discoverBots(this.hub);
      for (const id of touched) profileName(this.hub, id);
      try {
        return await run();
      } catch (error) {
        if (error instanceof ProfileWritesUnavailable) this.canSort = false;
        throw error;
      } finally {
        await this.reread(touched);
        this.emitSoon();
      }
    });
    this.writes = next.catch(() => undefined);
    return next;
  }

  /** Writes ui_meta records on one profile through the owner of their compare-and-swap. */
  private async configure(
    id: string,
    records: (row: Parameters<typeof sectionPlacement>[0]) => Record<string, unknown>,
  ): Promise<void> {
    const { look } = await profiles.configureProfile(this.hub, profileName(this.hub, id), {
      uiMeta: records,
    });
    if (look === "unavailable")
      throw new ProfileWritesUnavailable("Hermes does not take ui_meta writes");
  }

  private writeList(change: (list: SectionRef[]) => SectionRef[]): Promise<void> {
    return this.configure(botIdOf(this.hub, "default"), (row) =>
      sectionListRecords(row, (stored) => change(this.sections(stored))),
    );
  }

  private async place(botIds: string[], section: SectionRef | null): Promise<void> {
    for (const id of botIds) await this.configure(id, (row) => placementRecords(row, section));
  }

  /** A stored chat read begun after a reply was seen ending carries that reply, so its end counts. */
  private keep(entry: Entry, profile: Entry["profile"], askedAt: number): void {
    const first = entry.readAt === 0;
    entry.profile = profile;
    entry.readAt = askedAt;
    entry.stale = entry.staleAt > askedAt;
    if (entry.live.endedAt <= askedAt) entry.movedAt = Math.max(entry.movedAt, entry.live.endedAt);
    if (first || readAtRest(entry.live, askedAt))
      entry.last = lastOf(profile?.canonical_session, entry.movedAt);
  }

  private async reread(ids: string[]): Promise<void> {
    await Promise.all(
      [...new Set(ids)].map(async (id) => {
        const entry = this.entries.get(id);
        if (!entry) return;
        const askedAt = Date.now();
        const profile = await withTimeout(
          readRosterProfile(companyBot(this.hub, id)),
          CALL_TIMEOUT_MS,
        ).catch(() => undefined);
        if (profile === undefined) {
          entry.stale = true;
          return;
        }
        this.keep(entry, profile, askedAt);
      }),
    );
  }
}

function newSectionId(): string {
  return `sec-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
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
