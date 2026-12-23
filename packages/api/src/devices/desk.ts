import { createHash, randomBytes } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";

import { followAccess } from "@novogent/auth/bot-access";
import { readConversationsWith } from "@novogent/auth/conversations";
import type { Database } from "@novogent/db";
import { hermesInstallation } from "@novogent/db/schema/installations";
import {
  DeviceRefused,
  installIdSchema,
  type BotConnection,
  type DeviceConnection,
  type DeviceRequest,
} from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";

import { activeBinding } from "../company/bindings";
import { answersOnApps } from "../company/several";
import { followWorkPlace, readWorkPlace } from "../company/work-place";
import type { Context } from "../context";
import type { botAllowedInput, DeviceAnswer, SentFrom } from "../schemas/devices";
import { denial, runningMessage, type Place } from "./check";
import { DeviceLink, type LinkOwner } from "./link";
import { recordComputer } from "./record";

// Whose computer a turn may use (ADR-031). A person's desktop app holds a link; a message sent from
// it carries a mark that link confirms; and every request Hermes makes in the message's turn is
// checked again here before it goes to that one link. All of it is in memory: after a restart no
// link, mark or grant is left, so a turn that outlived the server gets no computer.

const RULE_EVERY_MS = 10_000;
/** How often an open route is checked for what announces nothing, such as a sign-in that ended. */
const CHECK_MS = 5_000;
const CONFIRM_MS = 5_000;
const ATTACH_MS = 15_000;
/** Hermes waits 600 s for a grant and 30 s past a command's own time; the server gives up first. */
const AUTHORIZE_MS = 590_000;
const EXEC_GRACE_MS = 20_000;
const SHORT_MS = 8_000;
/** A mark opens work for this long after its message was sent. */
const MARK_MS = 30 * 60_000;
/** A grant given while its mark was open lasts for its turn, and never longer than this. */
const GRANT_MS = 4 * 3_600_000;
/** A chat keeps its connection this long after its last marked turn, so the next message is quick. */
const IDLE_MS = 10 * 60_000;
const REQUEST_BYTES = 8 << 20;
const OUTPUT_BYTES = 1 << 20;
const LINKS_PER_PERSON = 20;
const MARKS_KEPT = 10_000;

const digest = (value: string) => createHash("sha256").update(value).digest("hex");
const unknown = () => new DeviceRefused("This turn did not start on that computer");

const results = {
  confirm: z.object({ confirmed: z.boolean() }),
  authorize: z.object({
    grant: z.string().min(1).max(200).nullish(),
    scope: z.enum(["once", "session"]).nullish(),
    expires_in_s: z.int().nullish(),
    denied: z.boolean().nullish(),
    reason: z.string().max(500).nullish(),
  }),
  exec: z.object({
    output: z.string(),
    exit_code: z.int(),
    truncated: z.boolean().default(false),
  }),
  cancel: z.object({ cancelled: z.boolean() }),
  release: z.object({ released: z.boolean() }),
};

/** The last 1 MiB of what a command wrote, from a whole character on. */
function lastOutput({ output, exit_code, truncated }: z.infer<typeof results.exec>) {
  const bytes = Buffer.from(output);
  if (bytes.length <= OUTPUT_BYTES) return { output, exit_code, truncated };
  let from = bytes.length - OUTPUT_BYTES;
  while (((bytes[from] ?? 0) & 0xc0) === 0x80) from += 1;
  return { output: bytes.subarray(from).toString("utf8"), exit_code, truncated: true };
}

type SignIn = Pick<LinkOwner, "userId" | "sessionId">;

/** One message sent from a computer. */
interface Mark {
  link: DeviceLink;
  /** `person:<user id>/<operation>`, how the submission Hermes names begins. */
  submission: string;
  digest: string;
  sentAt: number;
  started: boolean;
  /** The change log names the turn once; commands that start together wait for the same entry. */
  recorded: Promise<void> | null;
}

/** Tells the mark's computer that its turn is over, so a question it still shows closes. */
const over = (mark: Mark) => mark.link.over(mark.digest);

const names = (mark: Mark, running: string | null) =>
  running !== null && (running === mark.submission || running.startsWith(`${mark.submission}/`));

/** The computer of one message, for whoever hands the message to Hermes. */
export interface TurnComputer {
  /** Before Hermes is given the message as `submission`; without a connection it goes without. */
  attach: (bot: BotConnection, submission: string) => Promise<void>;
  /** The message did not become a turn of its own. */
  drop: () => void;
}

/** A computer on a conversation, until anything it stands on ends. */
class Route {
  private readonly ended = new AbortController();
  private readonly grants = new Map<string, Mark>();
  private readonly commands = new Set<string>();
  /** The marks this route asked its computer about. */
  private readonly asked = new Set<Mark>();
  private readonly stops: (() => void)[] = [];
  private connection: Promise<DeviceConnection> | null = null;

  constructor(
    private readonly db: Database,
    private readonly chat: Chat,
    readonly link: DeviceLink,
  ) {}

  get over(): boolean {
    return this.ended.signal.aborted;
  }

  async open(bot: BotConnection): Promise<void> {
    const { os, arch } = this.link.owner;
    // A fresh ID for this opening alone: Hermes takes a computer from every chat that has its ID.
    this.connection = bot.openComputer(
      { id: randomBytes(16).toString("hex"), os, arch },
      this.chat.at.topic,
      (request, signal) => this.answer(request, signal),
    );
    const lost = () => this.end("The computer is not connected any more");
    this.link.closed.addEventListener("abort", lost, { once: true });
    const check = () => void this.check();
    const timer = setInterval(check, CHECK_MS);
    timer.unref();
    this.stops.push(
      () => this.link.closed.removeEventListener("abort", lost),
      () => clearInterval(timer),
      followAccess(this.db, check),
      followWorkPlace(this.db, check),
    );
    try {
      const { closed } = await this.connection;
      if (closed.aborted) throw new Error("The connection to Hermes ended");
      closed.addEventListener("abort", lost, { once: true });
      if (this.link.closed.aborted) lost();
    } catch (error) {
      this.end("The computer could not be connected");
      throw error;
    }
  }

  /** Takes the computer away: commands are stopped there, and Hermes hears why. */
  end(why: string): void {
    if (this.over) return;
    this.ended.abort(new DeviceRefused(why));
    for (const stop of this.stops) stop();
    this.grants.clear();
    for (const mark of this.asked) over(mark);
    void this.connection?.then((open) => open.close()).catch(() => undefined);
  }

  private async check(): Promise<void> {
    const why = await denial(this.db, this.link, this.chat.at).catch(
      () => "The server could not check whose computer this is",
    );
    if (why) this.end(why);
  }

  /** Decides on one request of Hermes, and hands it to this route's computer alone. */
  private async answer(request: DeviceRequest, signal: AbortSignal) {
    const until = AbortSignal.any([signal, this.ended.signal]);
    const { method, params } = request;
    if (method === "device.cancel") {
      // It only stops a command this route sent, also once the command's turn is over.
      if (!this.commands.has(params.exec_id)) throw unknown();
      return results.cancel.parse(await this.ask(method, params, "", SHORT_MS, until));
    }
    if (method === "device.release") {
      const key = digest(params.grant);
      const mark = this.grants.get(key);
      if (!mark) throw unknown();
      this.grants.delete(key);
      return results.release.parse(await this.ask(method, params, mark.digest, SHORT_MS, until));
    }
    if (Buffer.byteLength(JSON.stringify(params)) > REQUEST_BYTES)
      throw new Error("The request is larger than a computer is sent");
    const mark = await this.chat.markFor(this);
    this.asked.add(mark);
    const age = Date.now() - mark.sentAt;
    if (method === "device.authorize") {
      if (age >= MARK_MS) throw new DeviceRefused("The message was sent too long ago");
      const given = results.authorize.parse(
        await this.ask(method, params, mark.digest, AUTHORIZE_MS, until),
      );
      if (given.grant && !given.denied) this.grants.set(digest(given.grant), mark);
      return given;
    }
    if (this.grants.get(digest(params.grant)) !== mark || age >= GRANT_MS)
      throw new DeviceRefused("The computer has not allowed this in this turn");
    // Before the command, which does not run when nobody could read later that it did.
    mark.recorded ??= recordComputer(
      this.db,
      this.link.owner.userId,
      this.chat.at.botId,
      "used",
    ).catch((error: unknown) => {
      mark.recorded = null;
      throw error;
    });
    await mark.recorded;
    until.throwIfAborted();
    this.commands.add(params.exec_id);
    let finished = false;
    try {
      const done = results.exec.parse(
        await this.ask(method, params, mark.digest, params.timeout_s * 1000 + EXEC_GRACE_MS, until),
      );
      finished = true;
      return lastOutput(done);
    } finally {
      this.commands.delete(params.exec_id);
      // Nobody waits for the command any more, so it must not run on.
      if (!finished)
        this.link.tell({
          type: "request",
          method: "device.cancel",
          params: { exec_id: params.exec_id },
          ...this.chat.shown,
          turn: mark.digest,
        });
    }
  }

  private async ask(
    method: DeviceRequest["method"],
    params: Record<string, unknown>,
    turn: string,
    within: number,
    signal: AbortSignal,
  ) {
    return this.link.ask(
      { type: "request", method, params, ...this.chat.shown, turn },
      { within, signal },
    );
  }
}

/**
 * The marked messages of one conversation and the computers on it. Hermes gives a turn the computer
 * that was last put on the chat before the turn began, and lets it keep that one. So a message that
 * waits behind another computer's turn has its own put on ahead, beside the one in use.
 */
class Chat {
  private marks: Mark[] = [];
  private routes: Route[] = [];
  private bot: BotConnection | null = null;
  private unfollow: (() => void) | null = null;
  private timer: NodeJS.Timeout | null = null;
  private last: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly db: Database,
    readonly at: Place,
    /** The same as the person's app names it, whose main conversation has no topic. */
    readonly shown: Place,
    private readonly forget: () => void,
  ) {}

  /** One change of the computer at a time. */
  private inTurn<T>(work: () => Promise<T>): Promise<T> {
    const next = this.last.then(work, work);
    this.last = next.catch(() => undefined);
    return next;
  }

  attach(bot: BotConnection, mark: Mark): Promise<void> {
    return this.inTurn(async () => {
      if (this.bot !== bot) {
        this.unfollow?.();
        this.bot = bot;
        this.unfollow = bot.subscribe((event) => {
          if (
            (event.type === "turn.start" || event.type === "turn.complete") &&
            bot.belongsTo(event, this.at.topic)
          )
            void this.settle();
        });
      }
      this.marks.push(mark);
      this.wake(MARK_MS);
      let next = mark;
      try {
        const running = await this.running(bot);
        // Behind a running turn the first message that waits is next; else this one is.
        if (running !== null) next = this.waiting(running) ?? mark;
        await this.connect(bot, next.link);
      } catch {
        this.drop(next);
      }
    });
  }

  /** Whether a person's computer is on this conversation now. */
  get inUse(): boolean {
    return this.routes.some((route) => !route.over);
  }

  drop(mark: Mark): void {
    if (!this.marks.includes(mark)) return;
    this.marks = this.marks.filter((each) => each !== mark);
    over(mark);
  }

  private async running(bot: BotConnection): Promise<string | null> {
    return bot.runningSubmission(this.at.topic ?? (await bot.open(null)).sessionId);
  }

  /** The first message whose turn is still to come. */
  private waiting(running: string | null): Mark | undefined {
    return this.marks.find((mark) => !mark.started && !names(mark, running));
  }

  /** The mark of the turn that runs, when it was sent from this route's computer and still counts. */
  async markFor(route: Route): Promise<Mark> {
    if (!this.bot || route.over) throw unknown();
    const running = await runningMessage(this.bot, this.at.topic).catch(() => null);
    const mark = this.marks.find((each) => names(each, running));
    if (mark?.link !== route.link) throw unknown();
    const why = await denial(this.db, mark.link, this.at).catch(
      () => "The server could not check whose computer this is",
    );
    if (why) {
      route.end(why);
      throw new DeviceRefused(why);
    }
    mark.started = true;
    return mark;
  }

  /** Puts the next message's computer on the chat, and lets go of what no turn needs. */
  private settle(): Promise<void> {
    return this.inTurn(async () => {
      const { bot } = this;
      if (!bot) return;
      const running = await this.running(bot).catch(() => undefined);
      if (running === undefined) return this.wake(CHECK_MS);
      const now = Date.now();
      this.marks = this.marks.filter((mark) => {
        if (mark.link.closed.aborted) return false;
        if (names(mark, running)) return (mark.started = true);
        if (!mark.started && now - mark.sentAt < MARK_MS) return true;
        over(mark);
        return false;
      });
      const own = this.marks.find((mark) => names(mark, running));
      this.routes = this.routes.filter((route, at) => {
        const kept = !route.over && (route.link === own?.link || at === this.routes.length - 1);
        if (!kept) route.end("The turn that used this computer is over");
        return kept;
      });
      const next = this.waiting(running);
      if (next) await this.connect(bot, next.link).catch(() => this.drop(next));
      this.wake(this.marks.length > 0 ? MARK_MS : IDLE_MS);
    });
  }

  private async connect(bot: BotConnection, link: DeviceLink): Promise<void> {
    const latest = this.routes.at(-1);
    if (latest && !latest.over && latest.link === link) return;
    const why = await denial(this.db, link, this.at);
    if (why) throw new DeviceRefused(why);
    const route = new Route(this.db, this, link);
    this.routes.push(route);
    await route.open(bot);
  }

  private wake(after: number): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      if (this.marks.length > 0) void this.settle();
      else this.close("No message from that computer is being answered");
    }, after);
    this.timer.unref();
  }

  close(why: string): void {
    if (this.timer) clearTimeout(this.timer);
    this.unfollow?.();
    this.unfollow = null;
    this.bot = null;
    for (const mark of this.marks) over(mark);
    this.marks = [];
    for (const route of this.routes) route.end(why);
    this.routes = [];
    this.forget();
  }
}

export class DeviceDesk {
  private readonly links = new Set<DeviceLink>();
  private readonly chats = new Map<string, Chat>();
  /** Marks that were used, by digest: each serves one message, whatever its computer says later. */
  private readonly used = new Set<string>();

  constructor(private readonly db: Database) {}

  /** Opens a computer's stream, in place of an earlier one of the same sign-in and computer. */
  async open(owner: LinkOwner, signal?: AbortSignal): Promise<DeviceLink> {
    const link = new DeviceLink(owner);
    const say = async () => {
      const [{ value }, home] = await Promise.all([
        readWorkPlace(this.db),
        this.homeOf(owner.computer),
      ]);
      link.rule({ value, ...(home ? { home } : {}) });
    };
    // A rule that cannot be read is not said, and the app refuses everything once 30 s have passed.
    const again = () => void say().catch(() => undefined);
    const release = followWorkPlace(this.db, again);
    const timer = setInterval(again, RULE_EVERY_MS);
    timer.unref();
    const close = () => link.close();
    signal?.addEventListener("abort", close, { once: true });
    link.closed.addEventListener(
      "abort",
      () => {
        release();
        clearInterval(timer);
        signal?.removeEventListener("abort", close);
        this.links.delete(link);
      },
      { once: true },
    );
    try {
      await say();
      signal?.throwIfAborted();
      this.find(owner, owner.computer)?.close();
      const own = [...this.links].filter((each) => each.owner.userId === owner.userId);
      if (own.length >= LINKS_PER_PERSON) throw new ORPCError("TOO_MANY_REQUESTS");
      this.links.add(link);
      return link;
    } catch (error) {
      link.close();
      throw error;
    }
  }

  /** The Hermes of the workspace's own Bots, named for one computer; null before it is enrolled. */
  private async homeOf(computer: string): Promise<string | null> {
    const [row] = await this.db
      .select({ identity: hermesInstallation.identity })
      .from(hermesInstallation)
      .where(and(eq(hermesInstallation.primary, true), isNull(hermesInstallation.revokedAt)))
      .limit(1);
    const identity = installIdSchema.safeParse(row?.identity).data;
    return identity ? digest(`${computer}:${identity}`) : null;
  }

  /**
   * Records that the person allowed or turned off a Bot on this computer. Only the app that has the
   * computer's link open says it, for the account of its own sign-in; `false` without such a link.
   */
  async allowed(
    by: SignIn,
    { computer, botId, allowed }: z.infer<typeof botAllowedInput>,
  ): Promise<boolean> {
    if (!this.find(by, computer)) return false;
    await recordComputer(this.db, by.userId, botId, allowed ? "allowed" : "turnedOff");
    return true;
  }

  /** Takes a computer's answer; only a link of the same sign-in can have been asked. */
  answer({ userId, sessionId }: SignIn, given: DeviceAnswer): boolean {
    return [...this.links].some(
      (link) =>
        link.owner.userId === userId && link.owner.sessionId === sessionId && link.answer(given),
    );
  }

  private find(by: SignIn, computer: string) {
    return [...this.links].find(
      ({ owner }) =>
        owner.userId === by.userId &&
        owner.sessionId === by.sessionId &&
        owner.computer === computer,
    );
  }

  /**
   * The computer a message was sent from; null when nothing proves it, and the message then goes as
   * one from a browser does. `by` is the sign-in that sends it, and `hermes` says which messaging
   * apps reach the Bot.
   */
  async sentFrom(
    by: SignIn,
    at: Place,
    { computer, mark }: SentFrom,
    hermes: Context["hermes"],
  ): Promise<TurnComputer | null> {
    const link = this.find(by, computer);
    if (!link) return null;
    const key = digest(mark);
    if (this.used.has(key)) return null;
    this.used.add(key);
    for (const oldest of this.used) {
      if (this.used.size <= MARKS_KEPT) break;
      this.used.delete(oldest);
    }
    let topic: string | null;
    try {
      // The gateway client of a paired machine runs beside that Hermes (ADR-031, slice 6).
      if (!(await activeBinding(this.db, at.botId)).primary) return null;
      if (await denial(this.db, link, at)) return null;
      const { main } = await readConversationsWith(this.db, by.userId, at.botId);
      topic = at.topic === main ? null : at.topic;
      const [said, answersElsewhere] = await Promise.all([
        link.ask({ type: "confirm", mark, botId: at.botId, topic }, { within: CONFIRM_MS }),
        // A slow Hermes does not hold the message back.
        Promise.race([answersOnApps(hermes, at.botId), sleep(CONFIRM_MS, true, { ref: false })]),
      ]);
      if (answersElsewhere || !results.confirm.parse(said).confirmed) return null;
    } catch {
      return null;
    }
    let held: Mark | null = null;
    const chat = this.chatAt(at, topic);
    return {
      attach: async (bot, submission) => {
        // Hermes is given a message again while it still ends the turn before.
        if (held) return;
        held = {
          link,
          submission,
          digest: key,
          sentAt: Date.now(),
          started: false,
          recorded: null,
        };
        // A slow Hermes does not hold the message back; its turn then has no computer.
        await Promise.race([chat.attach(bot, held), sleep(ATTACH_MS, undefined, { ref: false })]);
      },
      drop: () => {
        if (held) chat.drop(held);
      },
    };
  }

  /** The Bots with a person's computer in a conversation now. */
  botsInUse(): Set<string> {
    return new Set([...this.chats.values()].filter((chat) => chat.inUse).map(({ at }) => at.botId));
  }

  private chatAt(at: Place, topic: string | null): Chat {
    const key = JSON.stringify([at.botId, at.topic]);
    const known = this.chats.get(key);
    if (known) return known;
    const chat = new Chat(this.db, at, { botId: at.botId, topic }, () => {
      if (this.chats.get(key) === chat) this.chats.delete(key);
    });
    this.chats.set(key, chat);
    return chat;
  }

  /** Ends every link and takes every computer away, when the server stops. */
  close(): void {
    for (const chat of this.chats.values()) chat.close("The server is stopping");
    for (const link of this.links) link.close();
  }
}

const desks = new WeakMap<Database, DeviceDesk>();

export function deviceDesk(db: Database): DeviceDesk {
  const desk = desks.get(db) ?? new DeviceDesk(db);
  desks.set(db, desk);
  return desk;
}
