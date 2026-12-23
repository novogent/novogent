import { randomBytes } from "node:crypto";

import { z } from "zod";

import type { Consents } from "./consent.ts";
import { runCommand, type RunningCommand } from "./executor.ts";
import {
  DeviceLink,
  Refusal,
  type DeviceAnswer,
  type DeviceConfirm,
  type DeviceRequest,
} from "./link.ts";
import { markDigest, Marks, type Place } from "./marks.ts";
import type { Question, Questions } from "./question.ts";
import type { Runs } from "./runs.ts";

/** A mark opens work for this long after its message was sent. */
const OPENS_MS = 30 * 60_000;
/** Nothing of a turn lasts longer than this after its message. */
const TURN_MS = 4 * 3_600_000;
/** The server gives a question up after 590 s; the box closes before. */
const ASK_MS = 580_000;

const authorizeSchema = z.object({
  summary: z.string().nullish(),
  detail: z.string().nullish(),
});
const execSchema = z.object({
  exec_id: z.string().min(1).max(64),
  grant: z.string().min(1).max(200),
  command: z.string(),
  login: z.boolean().default(false),
  timeout_s: z.int().min(1).max(86_400).default(180),
  stdin: z.string().nullish(),
  cwd: z.string().nullish(),
});
const cancelSchema = z.object({ exec_id: z.string() });
const releaseSchema = z.object({ grant: z.string() });

function read<T>(schema: z.ZodType<T>, params: unknown): T {
  const found = schema.safeParse(params);
  if (!found.success) throw new Refusal("This computer's app cannot read this request");
  return found.data;
}

/** The turn one marked message started. */
interface Turn extends Place {
  /** The window its message was sent from, in which a question about it is asked. */
  window: object;
  sentAt: number;
  end: AbortController;
  /** A question of this turn was closed without an answer that counts; it does not ask again. */
  refused: boolean;
}

export interface DeviceWorkspaceOptions {
  /** The workspace's address, from the app's settings. */
  server: string;
  /** Who is signed in there, or null. */
  account: (signal: AbortSignal) => Promise<string | null>;
  open: (computer: string, signal: AbortSignal) => Promise<AsyncIterable<unknown>>;
  answer: (answer: DeviceAnswer) => Promise<unknown>;
  /** The name the server gives a Bot, or null when it lists none with this id. */
  botName: (botId: string) => Promise<string | null>;
  /** Shows the question in `window` and gives the pressed button; null when it cannot be shown. */
  ask: (question: Question, window: object, signal: AbortSignal) => Promise<number | null>;
  runsHere: (home: string, computer: string) => boolean;
  /** What every command runs with. */
  machine: { shell: string; home: string; env: () => Record<string, string> };
  consents: Consents;
  questions: Questions;
  runs: Runs;
  log: (line: string) => void;
  now?: () => number;
}

const placeKey = ({ botId, topic }: Place) => JSON.stringify([botId, topic]);

/**
 * One workspace's work on this computer: what the person allowed, the turns their messages started,
 * and the commands that run for them. All but the person's answers is in memory and ends with the
 * link, the rule and the sign-in.
 */
export class DeviceWorkspace {
  private readonly options: DeviceWorkspaceOptions;
  private readonly now: () => number;
  private readonly computer: string;
  private readonly link: DeviceLink;
  private readonly marks: Marks;
  /** Who is signed in on the open stream. */
  private account: string | null = null;
  /** By the digest of their mark. */
  private readonly turns = new Map<string, Turn>();
  /** The turn each conversation last asked for; a later one means that the earlier is over. */
  private readonly latest = new Map<string, Turn>();
  private readonly grants = new Map<string, Turn>();
  private readonly commands = new Map<string, { place: string; running: RunningCommand }>();
  private readonly asking = new Map<string, Promise<void>>();

  constructor(options: DeviceWorkspaceOptions) {
    this.options = options;
    this.now = options.now ?? Date.now;
    this.computer = options.consents.computer(options.server);
    this.marks = new Marks(this.now);
    this.link = new DeviceLink({
      open: (signal) => this.open(signal),
      answer: options.answer,
      runsHere: (home) => options.runsHere(home, this.computer),
      work: {
        confirm: (asked) => this.confirm(asked),
        request: (asked, permit) => this.request(asked, permit),
        ended: () => this.stopEverything(),
        forbidden: () => {
          this.marks.clear();
          options.consents.withdraw(options.server);
        },
      },
      log: options.log,
      ...(options.now ? { now: options.now } : {}),
    });
  }

  run(): Promise<void> {
    return this.link.run();
  }

  /** Ends everything here at once, for a workspace that left the app or an app that closes. */
  stop(): void {
    this.link.stop();
    this.stopEverything();
    this.marks.clear();
  }

  /** Somebody signed in or out: what the earlier sign-in started ends, and the link opens anew. */
  signInChanged(): void {
    this.account = null;
    this.marks.clear();
    this.link.restart();
  }

  /** Ends every command, question and grant, and leaves the person's answers as they are. */
  stopEverything(): void {
    for (const turn of this.turns.values()) turn.end.abort();
    this.grants.clear();
  }

  /** The person turned a Bot on or off in the app's own window. */
  setAllowed(botId: string, allowed: boolean): void {
    if (this.account === null) return;
    this.options.consents.set(this.asked(botId, this.account), allowed);
    if (!allowed)
      for (const turn of this.turns.values()) if (turn.botId === botId) turn.end.abort();
  }

  /** What a page passes with one message sent from `window`; the caller has spent a press for it. */
  mark(place: Place, window: object): { computer: string; mark: string } | null {
    if (this.link.refusal() !== null || this.account === null) return null;
    return { computer: this.computer, mark: this.marks.give(place, this.account, window) };
  }

  private async open(signal: AbortSignal): Promise<AsyncIterable<unknown> | null> {
    this.account = null;
    const account = await this.options.account(signal);
    if (account === null || signal.aborted) return null;
    this.account = account;
    return this.options.open(this.computer, signal);
  }

  private asked(bot: string, account: string) {
    return { server: this.options.server, account, bot, computer: this.computer };
  }

  private confirm({ mark, botId, topic }: DeviceConfirm): boolean {
    const { account } = this;
    if (account === null) return false;
    const window = this.marks.use(mark, { botId, topic }, account);
    // A Bot that is off is not even told of this computer.
    if (!window || this.options.consents.answer(this.asked(botId, account)) === false) return false;
    const sentAt = this.now();
    const gone = (turn: Turn) => turn.end.signal.aborted || this.age(turn) >= TURN_MS;
    for (const held of [this.turns, this.latest, this.grants])
      for (const [key, turn] of held) if (gone(turn)) held.delete(key);
    this.turns.set(markDigest(mark), {
      botId,
      topic,
      window,
      sentAt,
      end: new AbortController(),
      refused: false,
    });
    return true;
  }

  /** A clock set back makes a message older than anything it could have started. */
  private age({ sentAt }: Turn): number {
    const age = this.now() - sentAt;
    return age < 0 ? Infinity : age;
  }

  private async request(
    asked: DeviceRequest,
    permit: AbortSignal,
  ): Promise<Record<string, unknown>> {
    switch (asked.method) {
      case "device.authorize":
        return this.authorize(asked, permit);
      case "device.exec":
        return this.exec(asked, permit);
      case "device.cancel": {
        // Also once the command's turn is over, so by its conversation and not by the turn.
        const { exec_id } = read(cancelSchema, asked.params);
        const command = this.commands.get(exec_id);
        if (command?.place !== placeKey(asked)) return { cancelled: false };
        command.running.cancel();
        return { cancelled: true };
      }
      case "device.release": {
        const { grant } = read(releaseSchema, asked.params);
        const own = this.grants.get(grant);
        const released = own !== undefined && own === this.turns.get(asked.turn);
        if (released) this.grants.delete(grant);
        return { released };
      }
    }
  }

  /** The turn a request belongs to, while it may still ask for anything. */
  private turnOf({ turn: digest, botId, topic }: DeviceRequest): Turn {
    const turn = this.turns.get(digest);
    if (!turn || turn.botId !== botId || turn.topic !== topic)
      throw new Refusal("This turn did not start on this computer");
    if (turn.end.signal.aborted) throw new Refusal("This turn is over on this computer");
    const key = placeKey(turn);
    const latest = this.latest.get(key);
    if (latest !== turn) {
      latest?.end.abort();
      this.latest.set(key, turn);
    }
    return turn;
  }

  private async authorize(asked: DeviceRequest, permit: AbortSignal) {
    const { account } = this;
    const turn = this.turnOf(asked);
    if (account === null) throw new Refusal("Nobody is signed in on this computer");
    if (this.age(turn) >= OPENS_MS) throw new Refusal("The message was sent too long ago");
    const { summary, detail } = read(authorizeSchema, asked.params);
    const about = this.asked(turn.botId, account);
    const signal = AbortSignal.any([permit, turn.end.signal, AbortSignal.timeout(ASK_MS)]);
    while (this.options.consents.answer(about) === null && !turn.refused) {
      const open = this.asking.get(turn.botId);
      if (open) await until(signal, open);
      else {
        const mine = this.askPerson(turn, about, detail || summary || "", signal).finally(() =>
          this.asking.delete(turn.botId),
        );
        this.asking.set(turn.botId, mine);
        await mine;
      }
      // The answer took its time, and everything it stands on may have changed meanwhile.
      if (permit.aborted || turn.end.signal.aborted || this.link.refusal() !== null)
        throw new Refusal("This turn is over on this computer");
      if (signal.aborted) turn.refused = true;
    }
    if (this.options.consents.answer(about) !== true)
      return { denied: true, reason: "The person has not allowed this Bot on this computer" };
    const grant = randomBytes(32).toString("hex");
    this.grants.set(grant, turn);
    return {
      grant,
      scope: "session",
      expires_in_s: Math.floor((TURN_MS - this.age(turn)) / 1000),
    };
  }

  private async askPerson(
    turn: Turn,
    about: Parameters<Consents["set"]>[0],
    command: string,
    signal: AbortSignal,
  ): Promise<void> {
    const name = await this.options.botName(turn.botId).catch(() => null);
    const host = new URL(this.options.server).host;
    const verdict =
      name === null
        ? "unasked"
        : await this.options.questions.ask(
            (open) => this.options.ask({ host, bot: name, command }, turn.window, open),
            signal,
          );
    if (signal.aborted) return;
    if (verdict === "no") this.options.consents.set(about, false);
    // A rule that grew old while the box was up allows no yes.
    else if (verdict === "yes" && this.link.refusal() === null)
      this.options.consents.set(about, true);
    else turn.refused = true;
  }

  private async exec(asked: DeviceRequest, permit: AbortSignal) {
    const { account } = this;
    const turn = this.turnOf(asked);
    const params = read(execSchema, asked.params);
    const age = this.age(turn);
    if (this.grants.get(params.grant) !== turn || age >= TURN_MS)
      throw new Refusal("This computer has not allowed this in this turn");
    if (account === null || this.options.consents.answer(this.asked(turn.botId, account)) !== true)
      throw new Refusal("This computer has not allowed this Bot");
    if (this.commands.has(params.exec_id)) throw new Refusal("This command runs already");

    const { machine, runs, server } = this.options;
    const { command, login, stdin, cwd } = params;
    const running = runCommand({
      shell: machine.shell,
      script: command,
      login,
      folder: cwd ?? null,
      stdin: stdin ?? null,
      timeoutMs: Math.min(params.timeout_s * 1000, TURN_MS - age),
      env: machine.env(),
      home: machine.home,
    });
    const ended = runs.begin({ at: this.now(), server, bot: turn.botId, command });
    this.commands.set(params.exec_id, { place: placeKey(turn), running });
    const over = AbortSignal.any([permit, turn.end.signal]);
    over.addEventListener("abort", running.cancel, { once: true });
    const result = await running.done;
    over.removeEventListener("abort", running.cancel);
    this.commands.delete(params.exec_id);
    ended(result.exit_code);
    return { ...result };
  }
}

/** Waits for `work` or the end of `signal`, whichever comes first. */
function until(signal: AbortSignal, work: Promise<unknown>): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const done = () => {
      signal.removeEventListener("abort", done);
      resolve();
    };
    signal.addEventListener("abort", done, { once: true });
    work.then(done, done);
  });
}
