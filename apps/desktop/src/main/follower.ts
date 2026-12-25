/**
 * Follows a company whose page is not loaded, so its tray count and its notes arrive without the
 * memory of a page: the same live stream, records and choices the page reads, over the company's
 * own session, worked out by the code the page uses (`@novogent/core/desktop`).
 */
import type { AppRouterClient } from "@novogent/api/routers/index";
import type { CallerRoster } from "@novogent/api/schemas/roster";
import type { SeenMarks } from "@novogent/api/schemas/seen";
import {
  botsPutOff,
  BudgetNews,
  DecisionNews,
  desktopAttention,
  desktopCallNote,
  desktopRing,
  followLive,
  isRefused,
  machineLabels,
  putOffsOf,
  ColleagueNews,
  GroupNews,
  LaterNews,
  ReminderNews,
  restartLive,
  RosterNews,
  rosterRows,
  rosterWords,
  UNREAD_CHOICES,
  watchSilence,
  welcomeBots,
  type DesktopNote,
  type NoteChoices,
  type PutOffs,
  type RestedAt,
} from "@novogent/core/desktop";
import { loadFixedT, type Language } from "@novogent/i18n";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { z } from "zod";

import type { CompanyLook } from "../shared/channels.ts";
import {
  attentionSchema,
  EMPTY_ATTENTION,
  noteSchema,
  ringSchema,
  type Attention,
  type Note,
  type Ring,
} from "./attention.ts";

/** How often it asks who is signed in, which also renews the sign-in's cookie. */
const CHECK_MS = 60_000;
/** The person's choices and the company's look are read again every this many checks. */
const CHOICES_EVERY = 5;

/** `Session.fetch` of the company's session partition. */
export type SessionFetch = (url: string, init: RequestInit) => Promise<Response>;

const sessionSchema = z.object({ session: z.object({ id: z.string() }) }).nullable();

export interface FollowerOptions {
  /** The company's origin. */
  server: string;
  fetch: SessionFetch;
  /** The person's read marks as the company's page last had them, until the server sends its own. */
  seen: SeenMarks;
  language: Language;
  attention: (attention: Attention) => void;
  note: (note: Note) => void;
  /** A Bot calls the person, or null once it stopped. */
  ring: (ring: Ring | null) => void;
  look: (look: CompanyLook) => void;
  /** Nobody is signed in: what was told no longer stands. */
  signedOut: () => void;
}

/** The API of `server` over the company's own session. */
export function companyClient(server: string, fetch: SessionFetch): AppRouterClient {
  return createORPCClient(
    new RPCLink({
      url: `${server}/rpc`,
      async fetch(request) {
        const body = request.method === "GET" ? undefined : await request.arrayBuffer();
        return watchSilence(
          await fetch(request.url, {
            method: request.method,
            headers: request.headers,
            ...(body?.byteLength ? { body } : {}),
            credentials: "include",
            signal: request.signal,
          }),
        );
      },
    }),
  );
}

export class CompanyFollower {
  /** What waits for the person, as last worked out; empty until the first roster. */
  attention: Attention = EMPTY_ATTENTION;
  /** Resolves once everything that already waited is known, so whatever comes next is news. */
  readonly ready: Promise<void>;

  readonly server: string;
  private readonly client: AppRouterClient;
  private readonly rosterNews = new RosterNews();
  private readonly decisionNews = new DecisionNews();
  private readonly groupNews = new GroupNews();
  private readonly budgetNews = new BudgetNews();
  private readonly reminderNews = new ReminderNews();
  private readonly laterNews = new LaterNews();
  private readonly colleagueNews = new ColleagueNews();
  private roster: CallerRoster | null = null;
  /** What the person put off, which the tray does not count until it is back. */
  private putOffs: PutOffs = new Map();
  private connected = false;
  private choices: NoteChoices = UNREAD_CHOICES;
  private seen: SeenMarks;
  private rested: RestedAt = {};
  private stopped = false;
  private checks = 0;
  private stopLive: (() => void) | null = null;
  private words: Awaited<ReturnType<CompanyFollower["speak"]>> | null = null;
  private readonly timer: NodeJS.Timeout;
  private settle: () => void = () => undefined;
  /** What a failed read left unheard; the next check reads it again. */
  private readonly missed = new Set<
    "decisions" | "budget" | "reminders" | "later" | "colleagues"
  >();
  private readonly first = { roster: false, decisions: false, budget: false };

  private readonly options: FollowerOptions;

  constructor(options: FollowerOptions) {
    this.options = options;
    this.server = options.server;
    this.seen = options.seen;
    this.client = companyClient(options.server, options.fetch);
    this.ready = new Promise((resolve) => {
      this.settle = resolve;
    });
    this.timer = setInterval(() => void this.check(), CHECK_MS);
    void this.start();
  }

  stop(): void {
    this.stopped = true;
    clearInterval(this.timer);
    this.stopLive?.();
    this.stopLive = null;
    this.options.ring(null);
  }

  /** The computer woke from sleep: the stream may be dead without an error. */
  wake(): void {
    void this.check();
    restartLive(this.client);
  }

  /** Answers a decision from its note's button; false when the server did not take the answer. */
  async answer(decision: string, choice: string): Promise<boolean> {
    try {
      await this.client.company.answer({ id: decision, choice, via: "notification" });
      return true;
    } catch {
      return false;
    }
  }

  /** Declines a ringing call from its note. One that is not reached stops by itself as missed. */
  async decline(id: string): Promise<void> {
    await this.client.notifications.settleCall({ id, as: "decline" }).catch(() => undefined);
  }

  /** The person says they had not asked for the Bot's call; false when the server did not take it. */
  async notAsked(botId: string): Promise<boolean> {
    try {
      await this.client.notifications.setBot({ botId, callsWhenAsked: false });
      return true;
    } catch {
      return false;
    }
  }

  private async speak() {
    const { language } = this.options;
    const { t: fixed } = await loadFixedT(language);
    const t = (key: string, values?: Record<string, string | number>): string =>
      fixed(key as Parameters<typeof fixed>[0], values ?? {}) as string;
    return { t, language, roster: rosterWords(t, language) };
  }

  private async start(): Promise<void> {
    this.words = await this.speak();
    await this.check();
  }

  /** Follows while someone is signed in; an unreachable server changes nothing. */
  private async check(): Promise<void> {
    const signedIn = await this.signedIn();
    if (this.stopped || signedIn === null) return;
    if (!signedIn) {
      this.stopLive?.();
      this.stopLive = null;
      this.roster = null;
      this.putOffs = new Map();
      this.attention = EMPTY_ATTENTION;
      this.options.signedOut();
      this.settle();
      return;
    }
    if (this.checks++ % CHOICES_EVERY === 0 || !this.stopLive) {
      await Promise.all([this.readChoices(), this.readLook()]);
      if (this.stopped) return;
      this.show();
    } else if (this.putOffs.size > 0) this.show();
    if (!this.stopLive) this.follow();
    if (this.missed.delete("decisions")) void this.readDecisions();
    if (this.missed.delete("budget")) void this.readBudget();
    if (this.missed.delete("reminders")) void this.readReminders();
    if (this.missed.delete("later")) void this.readLater();
    if (this.missed.delete("colleagues")) void this.readColleagues();
  }

  /** Null when the server gave no answer. */
  private async signedIn(): Promise<boolean | null> {
    try {
      const response = await this.options.fetch(`${this.server}/api/auth/get-session`, {
        credentials: "include",
        signal: AbortSignal.timeout(20_000),
      });
      if (!response.ok) return null;
      return sessionSchema.parse(await response.json()) !== null;
    } catch {
      return null;
    }
  }

  private follow(): void {
    this.stopLive = followLive(this.client, (signal) => {
      switch (signal.type) {
        case "open":
          this.connected = true;
          void this.readDecisions();
          void this.readBudget();
          void this.readPutOffs();
          void this.readReminders();
          void this.readLater();
          void this.readColleagues();
          break;
        case "drop":
          this.connected = false;
          this.options.ring(null);
          this.show();
          // The server also closes the stream of a sign-in that ended.
          void this.check();
          break;
        case "roster":
          this.roster = signal.roster;
          this.show();
          break;
        case "groups": {
          const { status, groups } = signal.groups;
          if (status !== "ready" || !this.words) break;
          const open = groups.filter((group) => !group.closed);
          this.say(this.groupNews.hear(open, this.choices, this.botName, this.words.t));
          break;
        }
        case "seen":
          this.seen = { ...this.seen, ...signal.marks };
          this.show();
          break;
        case "company":
          if (signal.topic === "decisions") void this.readDecisions();
          if (signal.topic === "budget") void this.readBudget();
          if (signal.topic === "cards") void this.readPutOffs();
          if (signal.topic === "reminders") void this.readReminders();
          if (signal.topic === "later") void this.readLater();
          if (signal.topic === "colleagues") void this.readColleagues();
          break;
        case "call": {
          // No page is loaded to play a tone, so the note makes its own sound.
          const ring = signal.call && this.words && desktopRing(signal.call, this.words.t, false);
          this.options.ring(ringSchema.safeParse(ring).data ?? null);
          break;
        }
        case "callNote": {
          const said = this.words && desktopCallNote(signal.note, this.choices, this.words.t);
          const note = noteSchema.safeParse(said);
          if (note.success) this.options.note(note.data);
          break;
        }
        default:
      }
    });
  }

  private async readChoices(): Promise<void> {
    this.choices = await this.client.notifications.overview({}).catch(() => this.choices);
  }

  private async readLook(): Promise<void> {
    const look = await this.client.company.appearance().catch(() => null);
    if (!look || this.stopped) return;
    const { name, hue, colour, logo } = look;
    this.options.look({ name, hue, colour, logo });
  }

  private botName = (id: string): string => {
    const bots = (this.roster?.bots ?? []).map((entry) => entry.bot);
    const machine = this.words && machineLabels(bots, this.words.t, this.words.language).get(id);
    return machine?.botName ?? bots.find((bot) => bot.id === id)?.name ?? id;
  };

  private async readDecisions(): Promise<void> {
    try {
      const { decisions } = await this.client.company.waiting();
      if (!this.words || this.stopped) return;
      const { t } = this.words;
      this.tell(this.decisionNews.hear(decisions, this.choices, this.botName, t), "decisions");
    } catch (error) {
      // What the person may not read has no news.
      if (isRefused(error)) this.tell([], "decisions");
      else this.missed.add("decisions");
    }
  }

  private async readPutOffs(): Promise<void> {
    const list = await this.client.putOff.list().catch(() => null);
    if (!list || this.stopped) return;
    this.putOffs = putOffsOf(list.items);
    this.show();
  }

  private async readReminders(): Promise<void> {
    try {
      const { reminders } = await this.client.reminders.list();
      if (!this.words || this.stopped) return;
      this.say(this.reminderNews.hear(reminders, this.choices, this.words.t));
    } catch (error) {
      // The first answer only says what was due before, so a lost one would swallow the next note.
      if (!isRefused(error)) this.missed.add("reminders");
    }
  }

  private async readColleagues(): Promise<void> {
    try {
      const [received, sent] = await Promise.all([
        this.client.colleagues.received(),
        this.client.colleagues.sent(),
      ]);
      if (!this.words || this.stopped) return;
      const { t } = this.words;
      this.say(this.colleagueNews.hear(received.requests, sent.requests, this.choices, t));
    } catch (error) {
      if (!isRefused(error)) this.missed.add("colleagues");
    }
  }

  private async readLater(): Promise<void> {
    try {
      const { messages } = await this.client.later.list();
      if (!this.words || this.stopped) return;
      this.say(this.laterNews.hear(messages, this.choices, this.words.t));
    } catch (error) {
      if (!isRefused(error)) this.missed.add("later");
    }
  }

  private async readBudget(): Promise<void> {
    try {
      const state = await this.client.budget.state();
      if (!this.words || this.stopped) return;
      const { t, language } = this.words;
      this.tell(this.budgetNews.hear(state, this.choices, this.botName, t, language), "budget");
    } catch (error) {
      if (isRefused(error)) this.tell([], "budget");
      else this.missed.add("budget");
    }
  }

  private show(): void {
    if (!this.roster || !this.words || this.stopped) return;
    const { bots, status, primaryId } = this.roster;
    const reachable = bots.filter((entry) => entry.reachable);
    if (status === "ready") this.seen = welcomeBots(this.seen, reachable) ?? this.seen;
    const { rows, rested } = rosterRows({
      // Without the stream nothing is known about what a Bot is doing now.
      bots: bots.map((entry) => ({ ...entry, reachable: this.connected && entry.reachable })),
      primaryId,
      rested: this.rested,
      seen: this.seen,
      doneUntil: {},
      viewing: null,
      now: Date.now(),
    });
    this.rested = rested;
    const { t, roster: words } = this.words;
    const attention = attentionSchema.safeParse(
      desktopAttention(
        rows,
        primaryId,
        this.choices,
        words,
        t,
        botsPutOff(rows, this.putOffs, Date.now()),
      ),
    );
    if (attention.success) {
      this.attention = attention.data;
      this.options.attention(attention.data);
    }
    if (status !== "loading")
      this.tell(this.rosterNews.hear(rows, this.choices, words, t), "roster");
  }

  private say(notes: readonly DesktopNote[]): void {
    for (const each of notes) {
      const note = noteSchema.safeParse(each);
      if (note.success) this.options.note(note.data);
    }
  }

  private tell(notes: readonly DesktopNote[], from: keyof CompanyFollower["first"]): void {
    this.say(notes);
    this.first[from] = true;
    if (this.first.roster && this.first.decisions && this.first.budget) this.settle();
  }
}
