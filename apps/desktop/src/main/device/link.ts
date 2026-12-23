/**
 * The link on which a workspace asks for work on this computer (ADR-031). It knows what the server
 * says, the rule above all, and hands a request on only while the rule allows it; whether the person
 * and the turn allow it is `workspace.ts`'s to say.
 */
import { z } from "zod";

import type { Standing } from "../../shared/computer.ts";

/** The one rule under which a person's computer may do work; every other value refuses. */
const ALLOWED = "people";
/** The server repeats the rule every 10 s. One older than this no longer counts. */
export const RULE_LASTS_MS = 30_000;
const RETRY_FIRST_MS = 1_000;
const RETRY_MOST_MS = 30_000;
/** Hermes's code for work its computer did not allow. */
const REFUSED = 4403;
const FAILED = 4500;

const id = z.string().min(1).max(200);
const place = { botId: z.string().min(1).max(200), topic: z.string().max(200).nullable() };
const confirmSchema = z.object({ type: z.literal("confirm"), id, mark: z.string(), ...place });
const requestSchema = z.object({
  type: z.literal("request"),
  id,
  method: z.enum(["device.authorize", "device.exec", "device.cancel", "device.release"]),
  params: z.record(z.string(), z.unknown()),
  ...place,
  turn: z.string(),
});
const messageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("rule"),
    // Any word is taken as a rule: one this version does not know refuses like the ones it does.
    value: z.string().max(64),
    /** The Hermes this workspace's Bots live in (`homeDigest`). */
    home: z.string().max(64).optional(),
  }),
  confirmSchema,
  requestSchema,
  z.object({ type: z.literal("over"), turn: z.string() }),
]);
export type DeviceConfirm = z.infer<typeof confirmSchema>;
export type DeviceRequest = z.infer<typeof requestSchema>;
interface Rule {
  value: string;
  home?: string | undefined;
  at: number;
}

export type DeviceAnswer =
  | { id: string; result: Record<string, unknown> }
  | { id: string; error: { code: number; message: string } };

/** Why this computer did not do what it was asked; the server hands the words to Hermes. */
export class Refusal extends Error {}

export interface DeviceWork {
  confirm: (asked: DeviceConfirm) => boolean;
  /** `permit` ends with the stream and with the rule; what the request started ends with it. */
  request: (asked: DeviceRequest, permit: AbortSignal) => Promise<Record<string, unknown>>;
  /** The turn that a marked message started is over, by the digest of its mark. */
  over: (turn: string) => void;
  /** The stream said its first rule, so the server knows this link. */
  began: () => void;
  /** The permit ended. Nothing of it counts under a later one, as the server keeps nothing either. */
  ended: () => void;
  /** The workspace said a rule that keeps Bots off people's computers. */
  forbidden: () => void;
}

export interface DeviceLinkOptions {
  /** Whether the workspace's address proves which machine answers there (`isProvenOrigin`). */
  proven: boolean;
  /** Opens the workspace's stream, which ends with `signal`; null while nobody is signed in. */
  open: (signal: AbortSignal) => Promise<AsyncIterable<unknown> | null>;
  answer: (answer: DeviceAnswer) => Promise<unknown>;
  /** Whether the Hermes the rule names is one on this computer. */
  runsHere: (home: string) => boolean;
  work: DeviceWork;
  log: (line: string) => void;
  now?: () => number;
}

/** One workspace's link. Links share nothing, so one workspace's rule says nothing about another. */
export class DeviceLink {
  private readonly lifetime = new AbortController();
  private readonly options: DeviceLinkOptions;
  private readonly now: () => number;
  /** The rule as this stream last said it. Never kept from an earlier stream or on the disk. */
  private rule: Rule | null = null;
  /** Lives while the stream says without a gap that people's computers may be used. */
  private permit: AbortController | null = null;
  private stream: AbortController | null = null;
  /** Ended by `restart`, so that the wait before the next stream ends too. */
  private again = new AbortController();
  private atHome = false;

  constructor(options: DeviceLinkOptions) {
    this.options = options;
    this.now = options.now ?? Date.now;
  }

  /** Keeps the link open until `stop`, and opens it again after a break or 30 s without a rule. */
  async run(): Promise<void> {
    if (!this.options.proven) return;
    let wait = RETRY_FIRST_MS;
    while (!this.lifetime.signal.aborted) {
      const again = new AbortController();
      this.again = again;
      if (await this.follow()) wait = RETRY_FIRST_MS;
      await pause(wait, AbortSignal.any([this.lifetime.signal, again.signal]));
      wait = again.signal.aborted ? RETRY_FIRST_MS : Math.min(wait * 2, RETRY_MOST_MS);
    }
  }

  stop(): void {
    this.lifetime.abort();
    this.revoke();
  }

  /** Ends the stream that is open, with all its work; `run` opens the next one at once. */
  restart(): void {
    this.again.abort();
    this.stream?.abort();
    this.revoke();
  }

  /** Why nothing may be done here for this workspace now; null when its rule allows it. */
  refusal(): string | null {
    const { rule } = this;
    if (!this.options.proven) return "The workspace's address does not prove which machine answers";
    if (!rule || !this.lasts(rule) || !this.permit)
      return "This computer does not know the workspace's rule on where Bots work";
    if (rule.value !== ALLOWED) return "The workspace's rule keeps Bots off this computer";
    if (!rule.home) return "The workspace does not say on which computer its Bots run";
    return null;
  }

  /** What the app's own window says of this workspace. */
  standing(): Standing {
    if (!this.options.proven) return "plain";
    if (this.atHome) return "here";
    if (this.refusal() === null) return "open";
    return this.rule && this.lasts(this.rule) && this.rule.value !== ALLOWED ? "closed" : "away";
  }

  /** A clock set back makes the age negative, which says as little as a rule too old. */
  private lasts(rule: Rule): boolean {
    const age = this.now() - rule.at;
    return age >= 0 && age < RULE_LASTS_MS;
  }

  private revoke(): void {
    this.rule = null;
    const { permit } = this;
    this.permit = null;
    if (!permit) return;
    permit.abort();
    this.options.work.ended();
  }

  private hear({ value, home }: Omit<Rule, "at">): void {
    const before = this.rule;
    // After a gap, as in sleep, what was running had no rule for a while and does not go on.
    if (before && (!this.lasts(before) || before.value !== value || before.home !== home))
      this.revoke();
    this.rule = { value, home, at: this.now() };
    this.permit ??= new AbortController();
    if (value !== ALLOWED) this.options.work.forbidden();
    if (home && this.options.runsHere(home)) {
      this.atHome = true;
      this.options.log("device link: closed, the workspace's Bots already run on this computer");
      this.stop();
    }
  }

  /** Reads one stream to its end; true when it said the rule at least once. */
  private async follow(): Promise<boolean> {
    const own = new AbortController();
    this.stream = own;
    const signal = AbortSignal.any([this.lifetime.signal, own.signal]);
    let timer = setTimeout(() => own.abort(), RULE_LASTS_MS);
    let told = false;
    this.revoke();
    try {
      const stream = await before(signal, this.options.open(signal));
      if (!stream) return false;
      const messages = stream[Symbol.asyncIterator]();
      for (;;) {
        // A stream that ignores its signal must not hold a dead link open.
        const next = await before(signal, messages.next());
        if (next.done) break;
        const message = messageSchema.safeParse(next.value);
        if (!message.success) this.refuseUnread(next.value);
        else if (message.data.type === "over") this.options.work.over(message.data.turn);
        else if (message.data.type === "rule") {
          this.hear(message.data);
          if (!told) this.options.work.began();
          told = true;
          clearTimeout(timer);
          timer = setTimeout(() => own.abort(), RULE_LASTS_MS);
        } else void this.reply(message.data);
      }
    } catch (error) {
      if (!this.lifetime.signal.aborted)
        this.options.log(`device link: ended (${error instanceof Error ? error.name : "unknown"})`);
    } finally {
      clearTimeout(timer);
      this.revoke();
      own.abort();
    }
    return told;
  }

  /** A message this version cannot read is refused, and the link goes on without it. */
  private refuseUnread(value: unknown): void {
    const about = z.object({ type: z.unknown(), id: z.unknown() }).partial().safeParse(value).data;
    // It may be a rule in a form of a later version, and may then forbid what the last one allowed.
    if (about?.type === "rule") return this.revoke();
    this.options.log("device link: refused a message it does not know");
    const known = id.safeParse(about?.id);
    if (known.success)
      this.send({
        id: known.data,
        error: { code: REFUSED, message: "This computer's app does not know this request" },
      });
  }

  /** Not awaited by the stream, since a command may run for hours while the rule is repeated. */
  private async reply(message: DeviceConfirm | DeviceRequest): Promise<void> {
    const why = this.refusal();
    if (message.type === "confirm") {
      const confirmed = why === null && this.options.work.confirm(message);
      return this.send({ id: message.id, result: { confirmed } });
    }
    try {
      const { permit } = this;
      if (why !== null || !permit) throw new Refusal(why ?? "The link was closed");
      const result = await this.options.work.request(message, permit.signal);
      this.send({ id: message.id, result });
    } catch (error) {
      // The method alone: a command, a file name or a grant never reaches a log.
      this.options.log(`device link: refused ${message.method}`);
      this.send({
        id: message.id,
        error:
          error instanceof Refusal
            ? { code: REFUSED, message: error.message }
            : { code: FAILED, message: "This computer could not do what was asked" },
      });
    }
  }

  private send(answer: DeviceAnswer): void {
    this.options.answer(answer).catch(() => {
      this.options.log("device link: an answer did not reach the workspace");
    });
  }
}

function pause(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener("abort", done, { once: true });
  });
}

/** What `work` gives, unless `signal` ends first. */
function before<T>(signal: AbortSignal, work: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const stop = () => reject(new Error("The link was closed"));
    if (signal.aborted) stop();
    signal.addEventListener("abort", stop, { once: true });
    work.then(resolve, reject).finally(() => signal.removeEventListener("abort", stop));
  });
}
