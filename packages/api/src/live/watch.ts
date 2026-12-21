import { readRosterProfile, type HermesHub } from "@novogent/hermes";

import { runRoutineAction } from "../company/ability-dispatch";
import { companyBot } from "../company/identity";
import type { CompanySource } from "../company/installations";
import { listRoutines, toRun } from "../routers/routines";
import type { ChatEvent } from "../schemas/chat";
import type { NoteFact } from "../schemas/notifications";
import type { Roster } from "../schemas/roster";
import type { Routine, RoutineList, RoutineRun } from "../schemas/routines";
import { botLive } from "./bot-live";
import { routineRow } from "./mapping";
import { rosterWatch } from "./roster";

/** Something to tell the person. An ask stays open under `key` until it is answered. */
export type Moment =
  | {
      kind: "note";
      fact: Exclude<NoteFact, { kind: "ask" | "decision" | "takeover" | "review" }>;
    }
  /**
   * Open until answered: a Bot's question, an escalation waiting for a decision, a review, or a
   * Bot's request for a person to take its computer over.
   */
  | {
      kind: "ask";
      key: string;
      fact: Extract<NoteFact, { kind: "ask" | "decision" | "takeover" | "review" }>;
    }
  | { kind: "answered"; key: string };

/** What the watcher reads, so a test can feed it without a Hermes. */
export interface WatchSources {
  /** The roster's live view; the listener also receives the roster as it stands. */
  subscribeRoster(listener: (roster: Roster) => void): () => void;
  /** A Bot Chat's live view, as `bots.events` serves it. */
  liveOf(botId: string): {
    subscribe(listener: (event: ChatEvent) => void): () => void;
    snapshot(): ChatEvent[];
  };
  /** Every Bot's routines as clients see them. */
  routines(): Promise<{
    listing: Pick<RoutineList, "routines" | "offline">;
    owners: ReadonlyMap<string, string>;
  }>;
  /** A routine's newest run with what the Bot wrote; null when it has none. */
  latestRun(botId: string, routineId: string): Promise<RoutineRun | null>;
  /** Calls back when Hermes says a Bot's routines changed (a run started or landed). */
  onRoutinesChanged(botId: string, listener: () => void): () => void;
  /** The routine a Bot Chat turn answered, by the name (or id) its stored row gives; null for none. */
  turnRoutine(botId: string, userRowId: number): Promise<string | null>;
}

/** How often the routines are read when Hermes says nothing. */
const ROUTINES_EVERY_MS = 30_000;
/** A run that just landed is read this soon after Hermes says so. */
const ROUTINES_SOON_MS = 1_500;

interface Followed {
  name: string;
  /** A turn started while followed, or was running when following began. */
  running: boolean;
  asks: Set<string>;
  release: (() => void)[];
}

interface RoutineMemory {
  botId: string;
  lastAt: number | null;
  /** The current run of failures was told already. */
  failing: boolean;
}

/**
 * What the server notices by itself, so notifications reach a person with every tab closed: a Bot
 * finishing a reply in its Bot Chat, a Bot starting to wait on the person and the person answering,
 * a routine whose results stay on the server finding something, and a routine starting to fail.
 * It follows the roster's live view and each Bot Chat's live view, the same ones the screens show,
 * and never answers or changes anything in Hermes.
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
  private stopped = false;
  private releaseRoster: (() => void) | null = null;

  constructor(
    private readonly sources: WatchSources,
    private readonly tell: (moment: Moment) => void,
    private readonly routinesEveryMs = ROUTINES_EVERY_MS,
  ) {}

  start(): void {
    this.releaseRoster = this.sources.subscribeRoster((roster) => this.onRoster(roster));
    this.routinesSoon(0);
  }

  stop(): void {
    this.stopped = true;
    this.releaseRoster?.();
    for (const bot of this.followed.values()) for (const release of bot.release) release();
    this.followed.clear();
    if (this.routineTimer) clearTimeout(this.routineTimer);
  }

  /** Reads the routines now and waits for it; tests call it instead of waiting for the timer. */
  async lookAtRoutines(): Promise<void> {
    if (this.readingRoutines || this.stopped) return;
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

  private onRoster(roster: Roster): void {
    // A roster that has not listed the Bots yet is not a roster without Bots.
    if (this.stopped || roster.status !== "ready") return;
    const listed = new Set<string>();
    for (const entry of roster.bots) {
      listed.add(entry.bot.id);
      const known = this.followed.get(entry.bot.id);
      if (known) known.name = entry.bot.name;
      else this.follow(entry.bot.id, entry.bot.name);
    }
    for (const [id, bot] of this.followed) {
      if (listed.has(id)) continue;
      for (const release of bot.release) release();
      for (const ask of bot.asks) this.tell({ kind: "answered", key: askKey(id, ask) });
      this.followed.delete(id);
    }
  }

  private follow(botId: string, name: string): void {
    const bot: Followed = { name, running: false, asks: new Set(), release: [] };
    this.followed.set(botId, bot);
    const live = this.sources.liveOf(botId);
    // Read and subscribed in one step, so no event falls between the two.
    for (const event of live.snapshot()) this.onEvent(botId, bot, event);
    bot.release.push(live.subscribe((event) => this.onEvent(botId, bot, event)));
    bot.release.push(
      this.sources.onRoutinesChanged(botId, () => this.routinesSoon(ROUTINES_SOON_MS)),
    );
  }

  private onEvent(botId: string, bot: Followed, event: ChatEvent): void {
    switch (event.type) {
      case "turn.start":
        bot.running = true;
        return;
      case "turn.end": {
        const wasRunning = bot.running;
        bot.running = false;
        // A stopped reply takes its questions with it, as the chat shows it.
        if (event.status === "interrupted") {
          for (const ask of bot.asks) this.tell({ kind: "answered", key: askKey(botId, ask) });
          bot.asks.clear();
        }
        // A turn that stopped or failed is the person's to see, not news; one never seen running
        // (an ending replayed to a late listener) is not either.
        if (!wasRunning || event.status !== "complete") return;
        void this.reply(botId, bot.name, event.text, event.userRowId, event.assistantRowId);
        return;
      }
      case "ask.open":
        if (bot.asks.has(event.ask.id)) return;
        bot.asks.add(event.ask.id);
        this.tell({
          kind: "ask",
          key: askKey(botId, event.ask.id),
          fact: { kind: "ask", botId, botName: bot.name, ask: event.ask },
        });
        return;
      case "ask.close":
        if (!bot.asks.delete(event.id)) return;
        this.tell({ kind: "answered", key: askKey(botId, event.id) });
        return;
      default:
        return;
    }
  }

  // ── Routines ──────────────────────────────────────────────────────────────

  private routinesSoon(ms: number): void {
    if (this.stopped || Date.now() + ms >= this.routineDue) return;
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
   * opens the chat at the reply's stored row, or at the message it answered.
   */
  private async reply(
    botId: string,
    botName: string,
    text: string,
    userRowId: number | undefined,
    assistantRowId: number | undefined,
  ): Promise<void> {
    const candidates = this.routineList.filter(
      (routine) => routine.botId === botId && routine.delivery.chat,
    );
    let routineId: string | undefined;
    if (userRowId !== undefined && candidates.length > 0) {
      const named = await this.sources.turnRoutine(botId, userRowId).catch(() => null);
      const matches = candidates.filter(
        (routine) => routine.name === named || routine.id === named,
      );
      if (matches.length === 1) routineId = matches[0]?.id;
    }
    const rowId = assistantRowId ?? userRowId;
    this.tell({
      kind: "note",
      fact: {
        kind: "reply",
        botId,
        botName,
        text,
        ...(routineId ? { routineId } : {}),
        ...(rowId !== undefined ? { rowId } : {}),
      },
    });
  }

  private async readRoutines(): Promise<void> {
    const {
      listing: { routines: list, offline },
      owners,
    } = await this.sources.routines();
    const missing = new Set(offline);
    this.routineList = list;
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
      if (at === null || at === memory.lastAt) continue;
      memory.lastAt = at;
      const botName =
        this.followed.get(routine.botId)?.name ?? owners.get(routine.botId) ?? routine.botId;
      await this.landed(routine, memory, botName);
    }
    // A disconnected Bot still owns its last run. Forget it only after a live listing omits it.
    for (const [key, memory] of this.routineMemory)
      if (!listed.has(key) && !missing.has(memory.botId)) this.routineMemory.delete(key);
    for (const botId of this.waitingAtStart)
      if (!missing.has(botId)) this.waitingAtStart.delete(botId);
    this.routinesSeen = true;
  }

  private async landed(routine: Routine, memory: RoutineMemory, botName: string): Promise<void> {
    const about = { botId: routine.botId, botName, routineId: routine.id, routine: routine.name };
    if (routine.lastRun?.outcome === "failed" && routine.failing?.kind === "run") {
      if (!memory.failing) {
        this.tell({
          kind: "note",
          fact: { kind: "routineFailed", ...about, reason: routine.failing.reason },
        });
      }
      memory.failing = true;
      return;
    }
    memory.failing = false;
    if (routine.lastRun?.outcome !== "ok") return;
    // A result delivered to the Bot Chat is told as the Bot's reply there; one sent to a messaging
    // platform already reached the person there.
    if (routine.delivery.chat || routine.delivery.channels.length > 0) return;
    const run = await this.sources.latestRun(routine.botId, routine.id).catch(() => null);
    // A quiet run (the Bot answered that it had nothing to report) says nothing.
    if (!run || run.outcome !== "ok" || !run.output) return;
    this.tell({ kind: "note", fact: { kind: "routine", ...about, text: run.output } });
  }
}

const askKey = (botId: string, askId: string) => `${botId}\n${askId}`;

/** Watches the company's Hermes until stopped, telling `tell` what the people should hear. */
export function watchHermes(
  source: CompanySource,
  hub: HermesHub,
  tell: (moment: Moment) => void,
): BotWatch {
  const roster = rosterWatch(hub);
  const watch = new BotWatch(
    {
      subscribeRoster(listener) {
        const release = roster.subscribe(listener);
        listener(roster.current());
        return release;
      },
      liveOf: (botId) => botLive(hub, botId),
      routines: () => listRoutines(source),
      async latestRun(botId, routineId) {
        const reply = await runRoutineAction(source, botId, { op: "runs", routineId, limit: 1 });
        const run = reply.op === "runs" ? reply.value[0] : null;
        return run ? toRun(run) : null;
      },
      onRoutinesChanged: (botId, listener) =>
        companyBot(hub, botId).subscribe((event) => {
          if (event.type === "changed" && event.what === "cron") listener();
        }),
      async turnRoutine(botId, userRowId) {
        const bot = companyBot(hub, botId);
        const chat = (await readRosterProfile(bot))?.canonical_session;
        if (!chat) return null;
        const page = await bot.transcript(chat.resolved_id ?? chat.id, { limit: 8 });
        const row = page.rows.find((each) => each.row_id === userRowId);
        return row ? (routineRow(row)?.name ?? null) : null;
      },
    },
    tell,
  );
  watch.start();
  return watch;
}
