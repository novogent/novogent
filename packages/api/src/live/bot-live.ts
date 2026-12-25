import { companyBot } from "../company/identity";
import {
  botModels,
  cacheOf,
  helpers as hermesHelpers,
  profiles,
  type BotConnection,
  type HermesHub,
  type LostPrompt,
  type PendingAdmissions,
} from "@novogent/hermes";

import { PreviewLines } from "../files/previews";
import type { BackupReply } from "../schemas/backup-replies";
import type { BusyInput } from "../schemas/bots";
import type { Ask, Author, ChatEvent, QueuedMessage } from "../schemas/chat";
import { thinkingOf } from "../schemas/models";
import { toAsk, toChatEvent } from "./mapping";

/** Events kept for one running turn before older steps are dropped from the replay. */
const MAX_TURN_EVENTS = 4000;
/** Queued admission ids remembered, so a late end of one taken back is recognized. */
const MAX_KNOWN_ADMISSIONS = 200;
/** Changes Hermes reports within this pause make one history read on each open chat. */
const CHANGED_PAUSE_MS = 250;
/** Background requests a chat keeps for its apps; the oldest finished one goes first. */
const MAX_BACKGROUNDS = 20;

/** How long after a person stopped the helpers their report may still start a turn. */
const STOPPED_REPORT_MS = 30_000;
/** What Hermes calls the turn it starts to tell a Bot that its helpers are back. */
const HELPERS_REPORT = "async_delegation_complete";
/** Hermes notes that it will continue a helper just as the helper ends. */
const WAIT_NOTED_MS = 1_500;
/** How long after its time a waiting helper is looked for, and how often while it still waits. */
const RESUMED_MS = 60_000;
/** The longest a timer sleeps; a wait of days is looked at again before. */
const LOOK_AGAIN_MS = 60 * 60_000;

/** Adds an id to a set that forgets its oldest ids beyond the cap. */
function remember(ids: Set<string>, id: string): void {
  ids.delete(id);
  ids.add(id);
  if (ids.size > MAX_KNOWN_ADMISSIONS) ids.delete(ids.values().next().value ?? id);
}

type InfoEvent = Extract<ChatEvent, { type: "info" }>;

/** The parts of a Bot's connection the live view reads. */
export type BotLiveSource = Pick<
  BotConnection,
  | "subscribe"
  | "belongsTo"
  | "open"
  | "openAsks"
  | "chatInfo"
  | "queueState"
  | "readControl"
  | "resolveLost"
  | "runningHelpers"
>;
type HelperEvent = Extract<ChatEvent, { type: "helper" }>;
type SaidEvent = Extract<ChatEvent, { type: "said" }>;
type ReactionEvent = Extract<ChatEvent, { type: "reaction" }>;
type ConnectionEvent = Extract<ChatEvent, { type: "connection" }>;
type ControlEvent = Extract<ChatEvent, { type: "control" }>;
type BackgroundEvent = Extract<ChatEvent, { type: "background" }>;

const helperDone = (event: HelperEvent) =>
  event.status === "done" || event.status === "failed" || event.status === "stopped";
/** Cut off by a limit or a restart, and continued by Hermes later. */
const helperWaits = (event: HelperEvent) => event.resumes !== undefined;

/**
 * The server's live view of one chat of a Bot: its Bot Chat, or one of its topics. It stays subscribed for the server's lifetime, so a client
 * that connects mid-turn, or reconnects after a drop, first receives the running turn as it stands
 * (its text, steps and plan so far), the helpers still out (they may outlive the turn that sent
 * them), the open asks, the goal and the chat settings, and then every change. A finished turn is
 * not replayed: it is in the stored history.
 */
export class BotLive {
  private readonly listeners = new Set<(event: ChatEvent) => void>();
  /** Server parts that follow the chat without showing it, so stored history is not read for them. */
  private readonly observers = new Set<(event: ChatEvent) => void>();
  private turn: ChatEvent[] = [];
  private readonly asks = new Map<string, Ask>();
  private readonly helpers = new Map<string, HelperEvent>();
  /** The newest frame of each connection card, open or just settled. */
  private readonly connections = new Map<string, ConnectionEvent>();
  /** Background requests asked in this chat, running or finished, until a person dismisses one. */
  private readonly backgrounds = new Map<string, BackgroundEvent>();
  private control: ControlEvent | undefined;
  private info: InfoEvent = { type: "info" };
  /** Hermes's queue for the Bot Chat: messages to run after the current turn, oldest first. */
  private queue: QueuedMessage[] = [];
  private readonly everQueued = new Set<string>();
  /** Messages sent to run in place of the running turn (`runsNext`), never shown as waiting. */
  private readonly sentInstead = new Set<string>();
  /** Who sent each queued message this server saw, by admission id. */
  private readonly queuedAuthors = new Map<string, Author>();
  /** People's messages of the running turn, shown to every app until the turn ends. */
  private readonly saidNow = new Map<string, SaidEvent>();
  /** Whose message the next turn answers, set as a person sends to an idle chat. */
  private nextAuthor: Author | null = null;
  private runningFor: Author | null = null;
  private readonly everStarted = new Set<string>();
  /** Lost turns this view asked Hermes to resolve, so each is asked once. */
  private readonly resolving = new Set<string>();
  private ready: Promise<void> | null = null;
  private changedTimer: ReturnType<typeof setTimeout> | null = null;
  private helpersTimer: ReturnType<typeof setTimeout> | null = null;
  /** The model in the Bot's profile, as last read: the one a backup stands in for. */
  private usual: string | null = null;
  /** The backup model writing the running turn, and the one that wrote the turn before. */
  private backup: BackupReply | null = null;
  private lastBackup: BackupReply | null = null;
  /** Ends a turn that reports stopped helpers, while one may still start. */
  private endReport: { until: number; interrupt: () => Promise<unknown> } | null = null;

  constructor(
    private readonly bot: BotLiveSource,
    /** The topic this view follows; null for the Bot Chat. */
    private readonly topic: string | null,
    /** The model in the Bot's profile config, which its Bot Chat's next turn runs. */
    private readonly configuredModel: () => Promise<string | null>,
    /** The Bot's choice for messages sent while it writes a reply. */
    private readonly busyInput: () => Promise<BusyInput | null> = async () => null,
    /** What the Bot Chat cost so far, from Hermes's session store; `session.info` has no cost. */
    private readonly chatCost: () => Promise<botModels.SessionCost | null> = async () => null,
    /** The chat's helpers Hermes continues later. */
    private readonly waitingHelpers: () => Promise<hermesHelpers.WaitingHelper[]> = async () => [],
    /** What the profile's model, by its name, costs to read the chat again. */
    private readonly readPrice: (
      model: string | null,
    ) => Promise<botModels.ReadPrice | null> = async () => null,
  ) {
    bot.subscribe((event) => {
      // Hermes writes some things into the chat with no turn (a routine's result as a note) and
      // says only that its sessions changed; between turns, open chats read their history again.
      if (event.type === "changed" && event.what === "sessions") this.storedChanged();
      if (!bot.belongsTo(event, topic)) return;
      if (event.type === "session.info" && event.pending) this.applyPending(event.pending);
      if (event.type === "resync") this.resync();
      if (event.type === "fallback") return this.tookOver(event.model, event);
      if (event.type === "session.usage" && event.fallbackModel) this.tookOver(event.fallbackModel);
      // A queued message taken back ends with its own completion; the running turn goes on.
      if (event.type === "turn.complete" && event.admissionId && this.tookBack(event.admissionId))
        return;
      const out = toChatEvent(event, Date.now());
      if (!out) return;
      if (out.type === "info" && out.model && !this.running) {
        // Between turns Hermes names the last turn's model here; the profile's model replaces it.
        const { model: _last, ...rest } = out;
        if (Object.keys(rest).length > 1) this.apply(rest);
        void this.refreshInfo();
        return;
      }
      this.apply(out);
      if (out.type === "helper" && (out.status === "failed" || out.status === "stopped"))
        this.lookAtHelpers(WAIT_NOTED_MS);
      if (event.type === "turn.start" && event.origin === HELPERS_REPORT)
        void this.settleHelpers(false);
      if (event.type === "turn.start" && event.origin === HELPERS_REPORT && this.endReport) {
        if (Date.now() < this.endReport.until)
          void this.endReport.interrupt().catch(() => undefined);
        else this.endReport = null;
      }
    });
  }

  /**
   * A person stopped the helpers: Hermes still wakes the Bot with what they had, and the Bot would
   * send new ones for the same work. Such a turn is ended until the person writes again.
   */
  helpersStopped(interrupt: () => Promise<unknown>): void {
    this.endReport = { until: Date.now() + STOPPED_REPORT_MS, interrupt };
  }

  /**
   * A backup model writes the running turn. Hermes says from which model it switched only in the
   * turn of the switch; the replies after it name the backup alone, so they keep what was said then,
   * and a view that missed it reads the Bot's profile.
   */
  private tookOver(model: string, named?: { usual: string; reason?: BackupReply["reason"] }): void {
    if (!this.running || (!named && this.backup?.model === model)) return;
    const from = [this.backup, this.lastBackup].find((held) => held?.model === model);
    // A backup that fails too hands over to the next one, still for the Bot's own model.
    const first = named && this.backup?.model === named.usual ? this.backup : (named ?? from);
    const usual = first?.usual ?? this.usual;
    if (!usual || usual === model) return;
    this.backup = { model, usual, ...(first?.reason ? { reason: first.reason } : {}) };
    this.apply({ type: "backup", ...this.backup });
  }

  /**
   * After a gateway reconnect the queue may have moved out of sight, and a gateway that restarted
   * may have dropped the turn it was writing without a word. A turn Hermes no longer runs ends here
   * so open chats stop showing it as written; the history they then read says how it ended.
   */
  private resync(): void {
    void this.settleHelpers();
    const turn = this.turn[0];
    void this.bot.queueState(this.topic).then(
      (state) => {
        if (!state.running && turn && this.turn[0] === turn)
          this.apply({ type: "turn.end", status: "complete", text: "" });
        this.applyPending(state);
      },
      () => undefined,
    );
  }

  /**
   * Puts the helpers as Hermes holds them: one it continues later waits, and one it no longer runs
   * has ended, because one lost with its gateway never reports back. A helper waits its turn only
   * behind others, so one still queued is lost when Hermes runs none. Without `lost` only what waits
   * is settled: between two events of a batch, one that has not begun looks lost.
   */
  async settleHelpers(lost = true): Promise<void> {
    const asked = [...this.helpers.values()].filter((each) => each.status !== "done");
    if (asked.length === 0) return;
    const [running, waiting] = await Promise.all([
      this.bot.runningHelpers(this.topic).catch(() => null),
      this.waitingHelpers().catch(() => null),
    ]);
    if (waiting) this.showWaiting(waiting);
    if (!running) return;
    for (const { id } of asked) {
      const helper = this.helpers.get(id);
      if (!helper || helperDone(helper) || waiting?.some((each) => each.id === id)) continue;
      const { resumes, ...rest } = helper;
      if (!lost && resumes === undefined) continue;
      if (running.includes(id)) {
        if (resumes !== undefined)
          this.apply({ ...rest, status: "running", since: rest.since ?? Date.now() });
        continue;
      }
      // What waits cannot be told apart from what was lost while the list does not answer.
      if (resumes !== undefined && !waiting) continue;
      if (helper.status === "queued" && resumes === undefined && running.length > 0) continue;
      this.apply({ ...rest, status: "stopped" });
    }
  }

  /** Shows the helpers Hermes continues later, and looks again once the first one's time has come. */
  private showWaiting(waiting: readonly hermesHelpers.WaitingHelper[]): void {
    for (const { id, goal, at } of waiting) {
      const held = this.helpers.get(id);
      if (held?.status === "queued" && held.resumes === at) continue;
      this.apply({
        ...(held ?? { type: "helper", id, goal, index: 0, count: 1 }),
        status: "queued",
        resumes: at,
      });
    }
    if (waiting.length === 0) return;
    const first = Math.min(...waiting.map(({ at }) => at ?? 0));
    const left = Math.max(first - Date.now(), 0) + RESUMED_MS;
    this.lookAtHelpers(Math.min(left, LOOK_AGAIN_MS));
  }

  private lookAtHelpers(after: number): void {
    if (this.helpersTimer) clearTimeout(this.helpersTimer);
    this.helpersTimer = setTimeout(() => {
      this.helpersTimer = null;
      void this.settleHelpers(false);
    }, after);
    this.helpersTimer.unref();
  }

  private storedChanged(): void {
    if (this.running || this.changedTimer || this.listeners.size === 0) return;
    this.changedTimer = setTimeout(() => {
      this.changedTimer = null;
      if (!this.running) this.apply({ type: "refresh" });
    }, CHANGED_PAUSE_MS);
  }

  /** True while a turn is being written. */
  get running(): boolean {
    return this.turn.length > 0;
  }

  /** Whether a helper was cut off and waits until Hermes continues it. */
  helperWaits(id: string): boolean {
    const helper = this.helpers.get(id);
    return helper !== undefined && helperWaits(helper);
  }

  /** The helpers still out, those that wait to be continued too; they may outlive their turn. */
  helpersOut(): string[] {
    return [...this.helpers.values()].filter((each) => !helperDone(each)).map((each) => each.id);
  }

  /**
   * The person (`person:<user id>`) whose message the running turn answers; null between turns
   * and for a turn the Bot started itself or that began before this server saw it.
   */
  get turnAuthor(): string | null {
    return this.running ? (this.runningFor?.id ?? null) : null;
  }

  /** The person whose message an idle chat's next turn answers; set before the message goes. */
  expectTurn(author: Author | null): void {
    this.nextAuthor = author;
    this.endReport = null;
  }

  /**
   * A message sent to run in place of the running turn: Hermes lists it as waiting until that turn
   * stops, but it is shown as said, not as waiting, and its turn is its sender's.
   */
  runsNext(id: string, author: Author | null): void {
    remember(this.sentInstead, id);
    if (author) this.queuedBy(id, author);
  }

  /** Who sent a queued message, for its own turn and for taking it back. */
  queuedBy(id: string, author: Author): void {
    this.queuedAuthors.delete(id);
    this.queuedAuthors.set(id, author);
    if (this.queuedAuthors.size > MAX_KNOWN_ADMISSIONS)
      this.queuedAuthors.delete(this.queuedAuthors.keys().next().value ?? id);
  }

  /** The person who sent a queued message, when this server saw it sent. */
  queuedAuthor(id: string): string | undefined {
    return this.queuedAuthors.get(id)?.id;
  }

  /** Shows a person's message on every app following the chat until its turn ends. */
  said(event: SaidEvent): void {
    this.apply(event);
  }

  /** The preview lines of the reply being written. */
  private previews = new PreviewLines();

  /** Shows a person's reaction on every app following the chat: Hermes tells only the app that sent it. */
  reacted(event: ReactionEvent): void {
    this.apply(event);
  }

  /** Has every app following the chat read it again: its history or its records changed. */
  refreshed(): void {
    this.apply({ type: "refresh" });
  }

  /** The open asks, oldest first. */
  openAsks(): Ask[] {
    return [...this.asks.values()];
  }

  /**
   * Shows a message Hermes just queued behind the running turn, before its pending list says so.
   * False when no turn runs or the message already began its own: Hermes admits every message
   * through its queue, so an idle chat's message reads `queued` for a moment too.
   */
  addQueued(item: QueuedMessage): boolean {
    if (!this.running || this.everStarted.has(item.id)) return false;
    remember(this.everQueued, item.id);
    if (!this.queue.some((each) => each.id === item.id))
      this.apply({ type: "queue", items: [...this.queue, item] });
    return true;
  }

  /** A message waiting in the queue, as Hermes lists it. */
  queuedItem(id: string): QueuedMessage | undefined {
    return this.queue.find((item) => item.id === id);
  }

  /** Every message waiting in the queue, the next one first. */
  waiting(): readonly QueuedMessage[] {
    return this.queue;
  }

  /** Shows a background request on every app following the chat from the moment it is asked. */
  backgroundAsked(event: Omit<BackgroundEvent, "type" | "status">): void {
    this.apply({ type: "background", status: "running", ...event });
  }

  /** Takes a background request's card away on every app; false when it was not shown. */
  dismissBackground(id: string): boolean {
    if (!this.backgrounds.has(id)) return false;
    this.apply({ type: "background.dismissed", id });
    return true;
  }

  /** Drops a message from the queue as soon as the person takes it back, before Hermes says so. */
  forgetQueued(id: string): void {
    if (!this.queue.some((item) => item.id === id)) return;
    this.apply({ type: "queue", items: this.queue.filter((item) => item.id !== id) });
  }

  /** Opens the chat once, so events flow and asks raised before this server started appear. */
  start(): Promise<void> {
    this.ready ??= this.bot.open(this.topic).then(
      (chat) => {
        if (chat.connection) this.apply({ type: "connection", operation: chat.connection });
        // A finished turn leaves its plan in the chat's state; only a running one shows it live.
        if (chat.running && !this.running) {
          this.apply({ type: "turn.start", at: Date.now() });
          if (chat.todo && chat.todo.items.length > 0) {
            this.apply({ type: "plan", items: chat.todo.items, revision: chat.todo.revision });
          }
        }
        // After the turn, as in the snapshot, so the asks it raised land inside it.
        for (const ask of this.bot.openAsks(this.topic))
          this.apply({ type: "ask.open", ask: toAsk(ask) });
        // After the turn, so the queue behind it reads as waiting.
        this.applyPending(chat.pending);
        void this.refreshInfo();
        void this.waitingHelpers().then(
          (waiting) => this.showWaiting(waiting),
          () => undefined,
        );
        // A goal or loop set before this server started shows without waiting for a change.
        void this.bot.readControl(this.topic).then(
          (control) => {
            if (!this.control) this.apply({ type: "control", ...control });
          },
          () => undefined,
        );
      },
      (error: unknown) => {
        this.ready = null;
        throw error;
      },
    );
    return this.ready;
  }

  /** Reads the chat's settings and usage from Hermes and passes on what changed. */
  async refreshInfo(): Promise<void> {
    // `session.info` names the model of the agent Hermes built for the last turn until the next
    // turn rebuilds it, so between turns the profile's model is the one the next reply runs.
    const [info, configured, busyInput, cost] = await Promise.all([
      this.bot.chatInfo(this.topic).catch(() => null),
      this.configuredModel().catch(() => null),
      this.busyInput().catch(() => null),
      this.chatCost().catch(() => null),
    ]);
    if (configured) this.usual = configured;
    void this.refreshPrice(configured);
    if (!info && !configured && !busyInput && cost === null) return;
    const model = (this.running ? null : configured) ?? info?.model;
    const usage = info?.usage;
    const costUsd = usage?.cost_usd ?? cost?.usd;
    this.apply({
      type: "info",
      ...(model ? { model } : {}),
      ...(info?.reasoning_effort ? { thinking: thinkingOf(info.reasoning_effort) } : {}),
      ...(info?.yolo != null ? { askFirst: !info.yolo } : {}),
      ...(usage?.context_percent != null ? { contextPercent: usage.context_percent } : {}),
      ...(usage?.context_used != null ? { contextUsed: usage.context_used } : {}),
      ...(usage?.context_max != null ? { contextMax: usage.context_max } : {}),
      ...(costUsd != null ? { costUsd } : {}),
      ...(cost?.included ? { costIncluded: true } : {}),
      ...(usage?.avg_tps != null ? { tokensPerSecond: usage.avg_tps } : {}),
      ...cacheOf(usage),
      ...(busyInput ? { busyInput } : {}),
    });
  }

  /** Follows the info on its own, because a service's price list can take a while to load. */
  private async refreshPrice(model: string | null): Promise<void> {
    const readPrice = await this.readPrice(model).catch(() => null);
    const held = this.info.readPrice ?? null;
    if (readPrice?.input === held?.input && readPrice?.cached === held?.cached) return;
    this.apply({ type: "info", readPrice });
  }

  /** The state a new subscriber starts from. */
  snapshot(): ChatEvent[] {
    return [
      { type: "sync", running: this.running },
      ...(Object.keys(this.info).length > 1 ? [this.info] : []),
      ...(this.control ? [this.control] : []),
      // Always sent, so a client that reconnects drops what left the queue while it was away.
      { type: "queue", items: this.queue } as const,
      // The running turn first, so the asks it raised land inside it.
      ...this.turn,
      ...[...this.asks.values()].map((ask) => ({ type: "ask.open", ask }) as const),
      ...this.helpers.values(),
      ...this.connections.values(),
      ...this.saidNow.values(),
      ...this.backgrounds.values(),
    ];
  }

  subscribe(listener: (event: ChatEvent) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Hears every change as `subscribe` does, for a part of the server that follows the chat without
   * showing it: an observer alone does not make the view read the stored history again.
   */
  observe(observer: (event: ChatEvent) => void): () => void {
    this.observers.add(observer);
    return () => {
      this.observers.delete(observer);
    };
  }

  private apply(received: ChatEvent): void {
    let event = received;
    if (event.type === "text")
      for (const file of this.previews.read(event.text))
        this.apply({ type: "preview", file, path: file });
    else if (event.type === "text.break" || event.type === "step.start") this.previews.break();
    switch (event.type) {
      case "turn.start": {
        this.previews = new PreviewLines();
        // Hermes runs its queue oldest first, so a turn no send here started is the head's.
        const head = this.queue[0] ? this.queuedAuthors.get(this.queue[0].id) : undefined;
        this.runningFor = event.origin ? null : (this.nextAuthor ?? head ?? null);
        this.nextAuthor = null;
        if (this.runningFor) event = { ...event, by: this.runningFor };
        this.turn = [event];
        this.backup = null;
        // Helpers that reported back are in the history now; one whose batch is still out is not.
        for (const [id, helper] of this.helpers)
          if (
            ![...this.helpers.values()].some(
              (each) => each.batch === helper.batch && !helperDone(each),
            )
          )
            this.helpers.delete(id);
        for (const [id, card] of this.connections)
          if (card.operation.settled) this.connections.delete(id);
        break;
      }
      case "turn.end":
        if (this.backup) event = { ...event, backup: this.backup };
        this.lastBackup = this.backup;
        this.backup = null;
        this.turn = [];
        this.runningFor = null;
        // The stored history holds the turn's messages now; an app opened later reads them there.
        this.saidNow.clear();
        break;
      case "ask.open":
        if (this.asks.has(event.ask.id)) return;
        this.asks.set(event.ask.id, event.ask);
        break;
      case "ask.close":
        if (!this.asks.delete(event.id)) return;
        break;
      case "helper": {
        const helper = { ...this.helpers.get(event.id), ...event };
        if (event.resumes === undefined) delete helper.resumes;
        this.helpers.set(event.id, helper);
        break;
      }
      case "connection": {
        // A frame whose write counter is not higher than the one held is older, and dropped.
        const held = this.connections.get(event.operation.id);
        if (held && held.operation.seq >= event.operation.seq) return;
        this.connections.set(event.operation.id, event);
        break;
      }
      case "control":
        this.control = event;
        break;
      case "background": {
        // The result can arrive before the request is recorded; neither half is lost.
        const held = this.backgrounds.get(event.id);
        const finished = held && held.status !== "running" ? held : undefined;
        event = {
          ...held,
          ...event,
          ...(finished ? { status: finished.status } : {}),
          ...((finished?.text ?? event.text) !== undefined
            ? { text: finished?.text ?? event.text }
            : {}),
          // The asked event carries when it was asked; a result keeps that time.
          at: event.status === "running" ? event.at : (held?.at ?? event.at),
        };
        this.backgrounds.delete(event.id);
        this.backgrounds.set(event.id, event);
        if (this.backgrounds.size > MAX_BACKGROUNDS) {
          const oldest = [...this.backgrounds.values()].find((each) => each.status !== "running");
          if (oldest) this.backgrounds.delete(oldest.id);
        }
        break;
      }
      case "background.dismissed":
        this.backgrounds.delete(event.id);
        break;
      case "queue":
        this.queue = event.items;
        break;
      case "info":
        this.info = { ...this.info, ...event };
        break;
      case "said":
        this.saidNow.set(event.id, event);
        break;
      case "refresh":
        break;
      default:
        if (this.turn.length > 0) this.keep(event);
    }
    for (const listener of this.listeners) listener(event);
    for (const observer of this.observers) observer(event);
  }

  /** Takes Hermes's pending list: the queue as it stands, which queued messages began, lost turns. */
  private applyPending(pending: PendingAdmissions): void {
    for (const lost of pending.lost) this.resolveLost(lost);
    for (const id of pending.started) {
      remember(this.everStarted, id);
      // A queued message that began its own turn makes that turn its sender's.
      const author = this.queuedAuthors.get(id);
      if (author === undefined) continue;
      if (this.running) this.runningFor = author;
      else this.nextAuthor = author;
    }
    // Hermes lists a message sent to an idle chat as queued until it starts, so between turns only
    // a message already seen waiting is still waiting.
    const queued = pending.queued
      .filter((item) => !this.sentInstead.has(item.id))
      .filter((item) => this.running || this.everQueued.has(item.id))
      .map((item) => {
        const id = this.queuedAuthors.get(item.id)?.id;
        return item.author && id ? { ...item, author: { ...item.author, id } } : item;
      });
    for (const item of queued) remember(this.everQueued, item.id);
    const started = this.queue.filter((item) => pending.started.includes(item.id));
    const same =
      queued.length === this.queue.length &&
      queued.every((item, index) => item.id === this.queue[index]?.id);
    if (same && started.length === 0) return;
    this.apply({
      type: "queue",
      items: queued,
      ...(started.length ? { started: started.map((item) => item.id) } : {}),
    });
  }

  /**
   * A turn lost in an unclean gateway restart holds every message queued behind it until someone
   * resolves it. Nobody is asked (ADR-004): the chat goes on, and Hermes leaves the lost message in
   * the transcript with its notice, so the person sees it and can send it again.
   */
  private resolveLost(lost: LostPrompt): void {
    if (this.resolving.has(lost.id)) return;
    remember(this.resolving, lost.id);
    this.bot.resolveLost(lost, this.topic).then(
      () => this.apply({ type: "refresh" }),
      // The next pending list that still names it asks again.
      () => this.resolving.delete(lost.id),
    );
  }

  /** True for the end of a queued message that never started: it was taken back or dropped. */
  private tookBack(admissionId: string): boolean {
    if (!this.everQueued.has(admissionId) || this.everStarted.has(admissionId)) return false;
    this.forgetQueued(admissionId);
    return true;
  }

  /** Keeps a turn event for replay, joining consecutive text so a long reply stays one entry. */
  private keep(event: ChatEvent): void {
    const last = this.turn.at(-1);
    if (last && (event.type === "text" || event.type === "reasoning") && last.type === event.type) {
      this.turn[this.turn.length - 1] = { type: event.type, text: last.text + event.text };
      return;
    }
    this.turn.push(event);
    if (this.turn.length > MAX_TURN_EVENTS) {
      // Keep the turn's start and the newest events; the dropped middle is in the stored history.
      this.turn.splice(1, this.turn.length - MAX_TURN_EVENTS);
    }
  }
}

/** A model's price is read again after this long. */
const PRICE_KEPT_MS = 60 * 60_000;
const prices = new WeakMap<
  HermesHub,
  Map<string, { at: number; price: Promise<botModels.ReadPrice | null> }>
>();

/** The read price of a profile's model, kept for an hour: every reply asks for it. */
function keptReadPrice(
  hub: HermesHub,
  profile: string,
  model: string | null,
): Promise<botModels.ReadPrice | null> {
  let known = prices.get(hub);
  if (!known) {
    known = new Map();
    prices.set(hub, known);
  }
  const key = `${profile}\n${model ?? ""}`;
  const held = known.get(key);
  if (held && Date.now() - held.at < PRICE_KEPT_MS) return held.price;
  const price = botModels.readPrice(hub, profile);
  known.set(key, { at: Date.now(), price });
  price.catch(() => known.delete(key));
  return price;
}

const registries = new WeakMap<BotConnection, Map<string | null, BotLive>>();

/**
 * The live view of a Bot's chat (its Bot Chat for `topic` null), created on first use and kept for
 * the lifetime of that profile connection.
 */
export function botLive(hub: HermesHub, botId: string, topic: string | null = null): BotLive {
  return connectionLive(hub, companyBot(hub, botId), topic);
}

/** Stops one helper of a chat: at work, or waiting to be continued, which it then never is. */
export async function endHelper(
  hub: HermesHub,
  bot: BotConnection,
  helperId: string,
  topic: string | null,
): Promise<void> {
  const live = connectionLive(hub, bot, topic);
  if (!live.helperWaits(helperId)) return bot.interruptHelper(helperId, topic);
  const chat = await bot.open(topic);
  const session = chat.storedSessionId ?? chat.sessionId;
  // One that went on in the meantime is at work now.
  if (!(await hermesHelpers.cancelWaiting(hub, bot.profile, session, helperId)))
    await bot.interruptHelper(helperId, topic);
  await live.settleHelpers();
}

/** A companion already verified the profile on its own hub. Both paths reuse the same listener. */
export function connectionLive(
  hub: HermesHub,
  bot: BotConnection,
  topic: string | null = null,
): BotLive {
  let lives = registries.get(bot);
  if (!lives) {
    lives = new Map();
    registries.set(bot, lives);
  }
  let live = lives.get(topic);
  if (!live) {
    live = new BotLive(
      bot,
      topic,
      async () => (await profiles.readProfileRow(hub, bot.profile))?.model ?? null,
      () => profiles.readBusyInput(hub, bot.profile),
      async () => {
        const chat = await bot.open(topic);
        return botModels.sessionCost(hub, bot.profile, chat.storedSessionId ?? chat.sessionId);
      },
      async () => {
        const chat = await bot.open(topic);
        return hermesHelpers.waitingHelpers(
          hub,
          bot.profile,
          chat.storedSessionId ?? chat.sessionId,
        );
      },
      (model) => keptReadPrice(hub, bot.profile, model),
    );
    lives.set(topic, live);
  }
  return live;
}

/**
 * Reads the chat facts again (model, thinking, what a busy send does) in the Bot Chat and in every
 * topic of the Bot whose live view is open, after a change to the Bot that all its chats share.
 */
export async function refreshBotInfo(bot: BotConnection): Promise<void> {
  const lives = registries.get(bot);
  if (lives) await Promise.all([...lives.values()].map((live) => live.refreshInfo()));
}
