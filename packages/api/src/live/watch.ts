import type { CompanySource } from "../company/installations";
import type { ChatEvent } from "../schemas/chat";
import { groupAsk, type Group, type GroupsEvent } from "../schemas/groups";
import type { NoteFact } from "../schemas/notifications";
import type { RosterLive, RosterWork, SharedRoster } from "../schemas/roster";
import type { Routine, RoutineList, RoutineRun } from "../schemas/routines";
import { companyWatch } from "./company-watch";
import { followReply, type RunningReply } from "./running-reply";

/**
 * A reply in a chat the watcher follows, as it stands after each change, and null once none is
 * written. `lost`: the chat cannot be read for now, so nobody knows whether it goes on.
 */
export interface ReplyMoment {
  botId: string;
  botName: string;
  /** The person's own conversation or the topic it is in; neither for the Bot Chat. */
  session?: string;
  topic?: string;
  reply: RunningReply | null;
  lost?: true;
}

type AskKind = "ask" | "groupAsk" | "decision" | "takeover" | "review" | "rule";

/** Something to tell the person. An ask stays open under `key` until it is answered. */
export type Moment =
  | {
      kind: "note";
      /** Stable across subscriptions for a result that has no stored chat row. */
      eventId?: string;
      /** An open decision is told as an ask; only the reminder before its deadline is a note. */
      fact:
        | Exclude<NoteFact, { kind: AskKind }>
        | (Extract<NoteFact, { kind: "decision" }> & { reminder: { silence: string | null } });
    }
  /**
   * Open until answered: a Bot's question, what a Bot in a group waits for, an escalation waiting
   * for a decision, a review, a Bot's request for a person to take its computer over, or a changed
   * rule to keep or undo.
   */
  | { kind: "ask"; key: string; fact: Extract<NoteFact, { kind: AskKind }> }
  | { kind: "answered"; key: string };

/** What the watcher reads, so a test can feed it without a Hermes. */
export interface WatchSources {
  /** The roster's live view; the listener also receives the roster as it stands. */
  subscribeRoster(listener: (roster: SharedRoster) => void): () => void;
  /** The groups list's live view, once it was read; every group of the company. */
  subscribeGroups(listener: (groups: GroupsEvent) => void): () => void;
  /** Whether the Bot's session is a topic somebody here reads, by the company's own records. */
  isTopic(botId: string, session: string): Promise<boolean>;
  /**
   * Opens with the snapshot of the Bot Chat, or of the conversation `session`, and follows that
   * binding until aborted or disconnected.
   */
  followChat(
    botId: string,
    session: string | null,
    signal: AbortSignal,
    receive: (event: ChatEvent) => void,
    routinesChanged: () => void,
  ): Promise<void>;
  /** Every Bot's routines as clients see them. */
  routines(signal: AbortSignal): Promise<{
    listing: Pick<RoutineList, "routines" | "offline">;
    owners: ReadonlyMap<string, string>;
  }>;
  /** A routine's newest run with what the Bot wrote; null when it has none. */
  latestRun(botId: string, routineId: string, signal: AbortSignal): Promise<RoutineRun | null>;
  /**
   * Whether the newest run failed over an account or a connection whose repair is told already;
   * null while that cannot be said yet.
   */
  explained(routine: Routine): Promise<boolean | null>;
  /** What a turn there answered, by its stored row; null for a person, the board or anything else. */
  turnSource(
    botId: string,
    session: string | null,
    userRowId: number,
    signal: AbortSignal,
  ): Promise<TurnSource | null>;
}

/** Another Bot's message, or a routine's result by the name (or id) its stored row gives. */
export type TurnSource = { via: "teammate" } | { via: "routine"; routine: string | null };

/** How often the routines are read when Hermes says nothing. */
const ROUTINES_EVERY_MS = 30_000;
/** A run that just landed is read this soon after Hermes says so. */
const ROUTINES_SOON_MS = 1_500;

/** The Bot Chat, a person's own main conversation or a topic, by its session. */
interface Chat {
  session: string | null;
  topic: boolean;
  startedAt?: number;
  /** The reply being written, kept while the chat cannot be read. */
  reply: RunningReply | null;
  lastReply?: string;
  asks: Set<string>;
  release?: () => void;
}

interface Followed {
  name: string;
  profile: string;
  home?: string;
  routineActive: boolean;
  chats: Map<string | null, Chat>;
  /** Sessions running now that were looked up: being checked, or no topic of anybody's. */
  passed: Set<string>;
}

interface RoutineMemory {
  botId: string;
  lastAt: number | null;
  /** The current run of failures was told already. */
  failing: boolean;
  lastRunId?: string;
}

/**
 * What the server notices by itself, so notifications reach a person with every tab closed: a Bot
 * finishing or failing a reply in a person's main chat or a topic, a Bot starting to wait on them
 * and their answer, a Bot's reply in a group, a routine whose results stay on the server finding
 * something, and a routine starting to fail. It follows the roster's live view, the groups list and
 * each of those chats' live view, the ones the screens show, and never answers or changes anything
 * in Hermes.
 *
 * A topic is followed only while the roster lists it at work: Hermes already runs its session then,
 * so no topic holds one open for the watcher.
 *
 * What had already happened when it started is not news; a reply still being written or a question
 * still open then is told as it would have been. A Bot Chat compacted by Hermes keeps its live
 * view, so the watcher follows it without a new look.
 */
export class BotWatch {
  private readonly followed = new Map<string, Followed>();
  private readonly routineMemory = new Map<string, RoutineMemory>();
  private routinesSeen = false;
  private readonly waitingAtStart = new Set<string>();
  private routineList: Routine[] = [];
  private routineTimer: ReturnType<typeof setTimeout> | null = null;
  private routineDue = Number.POSITIVE_INFINITY;
  private readingRoutines = false;
  private readonly lifetime = new AbortController();
  private releaseRoster: (() => void) | null = null;
  private releaseGroups: (() => void) | null = null;
  /** The newest entry seen of each group; null until the groups were read once. */
  private groupSeqs: Map<string, number> | null = null;
  /** What Bots in groups wait for now, each told once, by `askKey` of the group. */
  private readonly groupAsks = new Set<string>();

  constructor(
    private readonly sources: WatchSources,
    private readonly tell: (moment: Moment) => void,
    private readonly routinesEveryMs = ROUTINES_EVERY_MS,
    private readonly tellReply: (moment: ReplyMoment) => void = () => undefined,
  ) {}

  start(): void {
    this.releaseRoster = this.sources.subscribeRoster((roster) => this.onRoster(roster));
    this.releaseGroups = this.sources.subscribeGroups((groups) => this.onGroups(groups));
    this.routinesSoon(0);
  }

  stop(): void {
    this.lifetime.abort();
    this.releaseRoster?.();
    this.releaseGroups?.();
    for (const [id, bot] of this.followed) this.disconnect(id, bot);
    this.followed.clear();
    if (this.routineTimer) clearTimeout(this.routineTimer);
  }

  /** Reads the routines now and waits for it; tests call it instead of waiting for the timer. */
  async lookAtRoutines(): Promise<void> {
    if (this.readingRoutines || this.lifetime.signal.aborted) return;
    this.readingRoutines = true;
    try {
      await this.readRoutines();
    } catch {
      // Hermes is away or restarting: the next look tries again.
    } finally {
      this.readingRoutines = false;
    }
  }

  // ── Bot Chats ─────────────────────────────────────────────────────────────

  private onRoster(roster: SharedRoster): void {
    if (this.lifetime.signal.aborted) return;
    if (roster.status !== "ready") {
      // A roster that is not available is not a roster without Bots.
      for (const [id, bot] of this.followed) this.disconnect(id, bot);
      return;
    }
    const listed = new Set<string>();
    for (const entry of roster.bots) {
      const { id, name, machine, profileName } = entry.bot;
      listed.add(id);
      const home = machine?.id ?? roster.companyId;
      let bot = this.followed.get(id);
      if (!bot) {
        bot = {
          name,
          home,
          profile: profileName,
          chats: new Map(),
          routineActive: false,
          passed: new Set(),
        };
        this.followed.set(id, bot);
      }
      bot.name = name;
      if (bot.home !== home || bot.profile !== profileName) {
        this.disconnect(id, bot);
        bot.home = home;
        bot.profile = profileName;
      }
      if (!entry.reachable || (machine && machine.state !== "online")) {
        this.disconnect(id, bot);
        continue;
      }
      const active = entry.elsewhere.some((work) => work.kind === "routine");
      if (bot.routineActive !== active) this.routinesSoon(ROUTINES_SOON_MS);
      bot.routineActive = active;
      this.look(id, bot, null, entry.live);
      for (const { session, live, followed } of entry.people)
        if (followed) this.look(id, bot, session, live);
      for (const [session, chat] of bot.chats)
        if (
          !chat.topic &&
          session !== null &&
          !entry.people.some((each) => each.session === session)
        )
          this.drop(id, bot, chat);
      this.lookAtTopics(id, bot, entry.elsewhere);
    }
    for (const [id, bot] of this.followed) {
      if (listed.has(id)) continue;
      for (const chat of bot.chats.values()) this.drop(id, bot, chat);
      this.followed.delete(id);
    }
  }

  /** Follows the topics at work now, and lets go of those at rest with nothing left to tell. */
  private lookAtTopics(botId: string, bot: Followed, elsewhere: readonly RosterWork[]): void {
    const waiting = new Map<string, boolean>();
    for (const work of elsewhere)
      if (work.kind === "chat" && work.session) waiting.set(work.session, work.waiting);
    for (const session of bot.passed) if (!waiting.has(session)) bot.passed.delete(session);
    for (const chat of bot.chats.values()) {
      if (!chat.topic || chat.session === null || waiting.has(chat.session)) continue;
      const telling = chat.startedAt !== undefined || chat.asks.size > 0;
      if (!chat.release || !telling) this.drop(botId, bot, chat);
    }
    for (const [session, asks] of waiting) {
      const known = bot.chats.get(session);
      if (known) {
        if (known.topic && !known.release) this.reopen(botId, bot, known, asks);
        continue;
      }
      if (bot.passed.has(session)) continue;
      bot.passed.add(session);
      void this.sources.isTopic(botId, session).then(
        (topic) => {
          const wanted = topic && bot.passed.has(session) && this.followed.get(botId) === bot;
          if (!wanted || bot.chats.has(session) || this.lifetime.signal.aborted) return;
          const chat: Chat = { session, topic: true, reply: null, asks: new Set() };
          bot.chats.set(session, chat);
          this.follow(botId, bot, chat);
        },
        () => bot.passed.delete(session),
      );
    }
  }

  /** Follows a topic again after a disconnect; one that waits for nobody now was answered. */
  private reopen(botId: string, bot: Followed, chat: Chat, waiting: boolean): void {
    if (!waiting) {
      for (const ask of chat.asks) this.tell({ kind: "answered", key: askKey(botId, ask) });
      chat.asks.clear();
    }
    this.follow(botId, bot, chat);
  }

  /** Follows a chat that is not followed yet, or no longer. */
  private look(botId: string, bot: Followed, session: string | null, live: RosterLive): void {
    const chat = bot.chats.get(session) ?? { session, topic: false, reply: null, asks: new Set() };
    bot.chats.set(session, chat);
    if (chat.release) return;
    // An open ask survives a disconnect, but can be answered while this machine is away.
    for (const ask of chat.asks) {
      if (live.asks.some((current) => current.id === ask)) continue;
      chat.asks.delete(ask);
      this.tell({ kind: "answered", key: askKey(botId, ask) });
    }
    this.follow(botId, bot, chat);
  }

  /** Forgets a chat that is gone, with the questions it had open. */
  private drop(botId: string, bot: Followed, chat: Chat): void {
    this.leave(botId, bot, chat);
    for (const ask of chat.asks) this.tell({ kind: "answered", key: askKey(botId, ask) });
    bot.chats.delete(chat.session);
    if (chat.reply) this.tellReply({ botId, botName: bot.name, ...inChat(chat), reply: null });
  }

  private leave(botId: string, bot: Followed, chat: Chat): void {
    const { release, reply } = chat;
    release?.();
    chat.release = undefined;
    chat.startedAt = undefined;
    // Told once: the roster comes again and again while a Bot cannot be reached.
    if (release && reply)
      this.tellReply({ botId, botName: bot.name, ...inChat(chat), reply, lost: true });
  }

  private disconnect(botId: string, bot: Followed): void {
    for (const chat of bot.chats.values()) this.leave(botId, bot, chat);
  }

  private follow(botId: string, bot: Followed, chat: Chat): void {
    const controller = new AbortController();
    const { signal } = controller;
    chat.release = () => controller.abort();
    const receive = (event: ChatEvent) => {
      if (signal.aborted) return;
      const reply = followReply(chat.reply, event);
      if (reply !== chat.reply) {
        chat.reply = reply;
        this.tellReply({ botId, botName: bot.name, ...inChat(chat), reply });
      }
      this.onEvent(botId, bot, chat, event);
    };
    const changed = () => {
      if (!signal.aborted) this.routinesSoon(ROUTINES_SOON_MS);
    };
    const reconnect = () => {
      if (signal.aborted) return;
      this.leave(botId, bot, chat);
      // A chat stream can end independently of the installation's roster connection.
      const timer = setTimeout(() => this.follow(botId, bot, chat), 5_000);
      timer.unref();
      chat.release = () => clearTimeout(timer);
    };
    this.routinesSoon(0);
    void this.sources
      .followChat(botId, chat.session, signal, receive, changed)
      .then(reconnect, reconnect);
  }

  private onEvent(botId: string, bot: Followed, chat: Chat, event: ChatEvent): void {
    switch (event.type) {
      case "sync":
        if (!event.running) chat.startedAt = undefined;
        return;
      case "turn.start":
        chat.startedAt = event.at;
        return;
      case "turn.end": {
        const start = chat.startedAt;
        chat.startedAt = undefined;
        // A stopped reply takes its questions with it, as the chat shows it.
        if (event.status === "interrupted") {
          for (const ask of chat.asks) this.tell({ kind: "answered", key: askKey(botId, ask) });
          chat.asks.clear();
        }
        // A turn the person stopped is not news to them; one never seen running (an ending
        // replayed to a late listener) is not either. One that failed by itself is.
        if (start === undefined || event.status === "interrupted") return;
        if (event.status === "error") {
          void this.failed(botId, bot, chat, event, start);
          return;
        }
        const row = event.assistantRowId ?? event.userRowId;
        const key = row === undefined ? `turn:${chat.session ?? botId}:${start}` : `row:${row}`;
        if (chat.lastReply === key) return;
        chat.lastReply = key;
        void this.reply(botId, bot, chat, event, row === undefined ? key : undefined);
        return;
      }
      case "ask.open":
        if (chat.asks.has(event.ask.id)) return;
        chat.asks.add(event.ask.id);
        this.tell({
          kind: "ask",
          key: askKey(botId, event.ask.id),
          fact: { kind: "ask", botId, botName: bot.name, ...inChat(chat), ask: event.ask },
        });
        return;
      case "ask.close":
        if (!chat.asks.delete(event.id)) return;
        this.tell({ kind: "answered", key: askKey(botId, event.id) });
        return;
      default:
        return;
    }
  }

  // ── Routines ──────────────────────────────────────────────────────────────

  private routinesSoon(ms: number): void {
    if (this.lifetime.signal.aborted || Date.now() + ms >= this.routineDue) return;
    if (this.routineTimer) clearTimeout(this.routineTimer);
    this.routineDue = Date.now() + ms;
    this.routineTimer = setTimeout(() => {
      this.routineTimer = null;
      this.routineDue = Number.POSITIVE_INFINITY;
      void this.lookAtRoutines().finally(() => this.routinesSoon(this.routinesEveryMs));
    }, ms);
    this.routineTimer.unref?.();
  }

  /**
   * A finished reply, named after the routine that started it when the Bot has routines that
   * deliver to its chat, so a person who muted that routine does not hear its result. Its note
   * opens the chat at the reply's stored row, or at the message it answered. A reply to another Bot
   * is between the two of them and is not told; one whose source cannot be read is.
   */
  private async reply(
    botId: string,
    bot: Followed,
    chat: Chat,
    { text, userRowId, assistantRowId }: Extract<ChatEvent, { type: "turn.end" }>,
    eventId?: string,
  ): Promise<void> {
    let routineId: string | undefined;
    if (userRowId !== undefined) {
      const source = await this.sources
        .turnSource(botId, chat.session, userRowId, this.lifetime.signal)
        .catch(() => null);
      if (source?.via === "teammate") return;
      const matches = this.routineList.filter(
        (routine) =>
          routine.botId === botId &&
          routine.delivery.chat &&
          source !== null &&
          (routine.name === source.routine || routine.id === source.routine),
      );
      if (matches.length === 1) routineId = matches[0]?.id;
    }
    if (this.followed.get(botId) !== bot) return;
    const rowId = assistantRowId ?? userRowId;
    this.tell({
      kind: "note",
      ...(eventId ? { eventId } : {}),
      fact: {
        kind: "reply",
        botId,
        botName: bot.name,
        ...inChat(chat),
        text,
        ...(routineId ? { routineId } : {}),
        ...(rowId !== undefined ? { rowId } : {}),
      },
    });
  }

  /** A reply that ended in an error; one to another Bot is between the two of them. */
  private async failed(
    botId: string,
    bot: Followed,
    chat: Chat,
    { error, userRowId }: Extract<ChatEvent, { type: "turn.end" }>,
    start: number,
  ): Promise<void> {
    if (userRowId !== undefined) {
      const source = await this.sources
        .turnSource(botId, chat.session, userRowId, this.lifetime.signal)
        .catch(() => null);
      if (source?.via === "teammate" || this.followed.get(botId) !== bot) return;
    }
    this.tell({
      kind: "note",
      eventId: `turn:${chat.session ?? botId}:${start}`,
      fact: {
        kind: "replyFailed",
        botId,
        botName: bot.name,
        ...inChat(chat),
        reason: error ?? "",
        ...(userRowId !== undefined ? { rowId: userRowId } : {}),
      },
    });
  }

  // ── Groups ────────────────────────────────────────────────────────────────

  /**
   * What a Bot in a group waits for, once until it is answered, and each reply a Bot wrote there
   * since the last look; replies there at the first look are old.
   */
  private onGroups({ status, groups }: GroupsEvent): void {
    if (status === "unreachable" || this.lifetime.signal.aborted) return;
    this.onGroupAsks(groups);
    const before = this.groupSeqs;
    this.groupSeqs = new Map(groups.map((group) => [group.id, group.seq]));
    if (!before) return;
    for (const group of groups) {
      const seen = before.get(group.id) ?? 0;
      for (const item of group.recent) {
        if (item.kind !== "reply" || item.seq <= seen) continue;
        this.tell({
          kind: "note",
          eventId: JSON.stringify([group.id, item.id]),
          fact: { kind: "groupReply", ...this.inGroup(group, item.botId), text: item.text },
        });
      }
    }
  }

  private onGroupAsks(groups: readonly Group[]): void {
    const open = new Set<string>();
    for (const group of groups)
      for (const approval of group.approvals ?? []) {
        const key = askKey(group.id, approval.id);
        open.add(key);
        if (this.groupAsks.has(key)) continue;
        this.groupAsks.add(key);
        const about = this.inGroup(group, approval.botId);
        this.tell({
          kind: "ask",
          key,
          fact: { kind: "groupAsk", ...about, ask: groupAsk(approval) },
        });
      }
    for (const key of this.groupAsks) {
      if (open.has(key)) continue;
      this.groupAsks.delete(key);
      this.tell({ kind: "answered", key });
    }
  }

  private inGroup({ id, name, members, createdAt }: Group, botId: string) {
    const seat = members.find((member) => member.botId === botId);
    return {
      botId,
      botName: this.followed.get(botId)?.name ?? seat?.name ?? botId,
      group: name,
      room: { id, botIds: members.map((member) => member.botId), createdAt },
    };
  }

  private async readRoutines(): Promise<void> {
    const {
      listing: { routines: list, offline },
      owners,
    } = await this.sources.routines(this.lifetime.signal);
    if (this.lifetime.signal.aborted) return;
    const missing = new Set(offline);
    this.routineList = [...list, ...this.routineList.filter((item) => missing.has(item.botId))];
    const first = !this.routinesSeen;
    if (first) for (const botId of missing) this.waitingAtStart.add(botId);
    const listed = new Set<string>();
    for (const routine of list) {
      const key = `${routine.botId}\n${routine.id}`;
      listed.add(key);
      const at = routine.lastRun?.at ?? null;
      let memory = this.routineMemory.get(key);
      if (!memory) {
        // At the first look every run is old news; a routine made since has news in every run.
        const baseline = first || this.waitingAtStart.has(routine.botId);
        memory = {
          botId: routine.botId,
          lastAt: baseline ? at : null,
          failing: baseline && routine.failing?.kind === "run",
        };
        this.routineMemory.set(key, memory);
      }
      if (at === null || (memory.lastAt !== null && at <= memory.lastAt)) continue;
      const botName =
        this.followed.get(routine.botId)?.name ?? owners.get(routine.botId) ?? routine.botId;
      if (await this.landed(routine, memory, botName)) memory.lastAt = at;
      if (this.lifetime.signal.aborted) return;
    }
    // A disconnected Bot still owns its last run. Forget it only after a live listing omits it.
    for (const [key, memory] of this.routineMemory)
      if (!listed.has(key) && !missing.has(memory.botId)) this.routineMemory.delete(key);
    for (const botId of this.waitingAtStart)
      if (!missing.has(botId)) this.waitingAtStart.delete(botId);
    this.routinesSeen = true;
  }

  /** Only advance past a local result once its home actually answered. */
  private async landed(routine: Routine, memory: RoutineMemory, botName: string): Promise<boolean> {
    const about = { botId: routine.botId, botName, routineId: routine.id, routine: routine.name };
    if (routine.lastRun?.outcome === "failed" && routine.failing?.kind === "run") {
      // What an open repair stands for is told once, there.
      const explained = await this.sources.explained(routine);
      if (explained !== false) return explained === true;
      if (!memory.failing) {
        this.tell({
          kind: "note",
          eventId: JSON.stringify(["failure", routine.botId, routine.id, routine.lastRun.at]),
          fact: { kind: "routineFailed", ...about, reason: routine.failing.reason },
        });
      }
      memory.failing = true;
      return true;
    }
    if (routine.lastRun?.outcome !== "ok") {
      memory.failing = false;
      return true;
    }
    const run = await this.sources
      .latestRun(routine.botId, routine.id, this.lifetime.signal)
      .catch(() => null);
    if (this.lifetime.signal.aborted) return false;
    // A result delivered to the Bot Chat is told as the Bot's reply there; one sent to a messaging
    // platform already reached the person there.
    const elsewhere = routine.delivery.chat || routine.delivery.channels.length > 0;
    if (!run || run.outcome === "running") {
      if (elsewhere) memory.failing = false;
      return elsewhere;
    }
    if (memory.lastRunId === run.id) return true;
    memory.lastRunId = run.id;
    if (run.outcome === "unchecked") {
      if (!memory.failing && !(await this.sources.explained(routine)))
        this.tell({
          kind: "note",
          eventId: JSON.stringify(["unchecked", routine.botId, routine.id, run.id]),
          fact: { kind: "routineFailed", ...about, reason: "", unchecked: run.source ?? "" },
        });
      memory.failing = true;
      return true;
    }
    memory.failing = false;
    if (elsewhere) return true;
    // A quiet run (the Bot answered that it had nothing to report) says nothing.
    const cut = run.outcome === "cut";
    if (!cut && (run.outcome !== "ok" || !run.output)) return true;
    this.tell({
      kind: "note",
      eventId: JSON.stringify(["run", routine.botId, routine.id, run.id]),
      fact: {
        kind: "routine",
        ...about,
        text: run.output ?? "",
        ...(cut ? { cut: true as const } : {}),
      },
    });
    return true;
  }
}

const inChat = ({ session, topic }: Chat) =>
  session === null ? {} : topic ? { topic: session } : { session };

/** `place` is the Bot whose chat asks, or the group. */
const askKey = (place: string, askId: string) => `${place}\n${askId}`;

/** Follow every installation in this company, even when its primary is offline. */
export function watchHermes(
  source: CompanySource,
  tell: (moment: Moment) => void,
  tellReply?: (moment: ReplyMoment) => void,
): BotWatch {
  const watch = new BotWatch(companyWatch(source), tell, undefined, tellReply);
  watch.start();
  return watch;
}
