/**
 * The link on which a workspace asks for work on this computer (ADR-031), and the refusal at its
 * end. Everything the server sends is refused: this version holds no consent and no code that runs a
 * command or reads a file. The app does not open the link yet, because no server serves it.
 */
import { z } from "zod";

/** The one rule under which a person's computer may do work; every other value refuses. */
const ALLOWED = "people";
/** The server repeats the rule every 10 s. One older than this no longer counts. */
export const RULE_LASTS_MS = 30_000;
const RETRY_FIRST_MS = 1_000;
const RETRY_MOST_MS = 30_000;
/** Hermes's code for work its computer did not allow. */
const REFUSED = 4403;

const id = z.string().min(1).max(200);
const requestSchema = z.object({
  type: z.literal("request"),
  id,
  method: z.enum(["device.authorize", "device.exec", "device.cancel", "device.release"]),
  /** Read by nothing here, so nothing in it can change the answer. */
  params: z.unknown(),
});
const messageSchema = z.discriminatedUnion("type", [
  // Any word is taken as a rule: one this version does not know refuses like the ones it does.
  z.object({ type: z.literal("rule"), value: z.string().max(64) }),
  requestSchema,
]);
export type DeviceRequest = z.infer<typeof requestSchema>;

/** Why this computer did not do what a request asked; the server hands it to Hermes. */
export interface DeviceRefusal {
  id: string;
  error: { code: typeof REFUSED; message: string };
}

export interface DeviceLinkOptions {
  /** Opens the workspace's stream; it ends with `signal`. */
  open: (signal: AbortSignal) => Promise<AsyncIterable<unknown>>;
  answer: (refusal: DeviceRefusal) => Promise<void>;
  log: (line: string) => void;
  now?: () => number;
}

/** One workspace's link. Links share nothing, so one workspace's rule says nothing about another. */
export class DeviceLink {
  private readonly lifetime = new AbortController();
  private readonly options: DeviceLinkOptions;
  private readonly now: () => number;
  /** The rule as this stream last said it. Never kept from an earlier stream or on the disk. */
  private rule: { value: string; at: number } | null = null;

  constructor(options: DeviceLinkOptions) {
    this.options = options;
    this.now = options.now ?? Date.now;
  }

  /** Keeps the link open until `stop`, and opens it again after a break or 30 s without a rule. */
  async run(): Promise<void> {
    let wait = RETRY_FIRST_MS;
    while (!this.lifetime.signal.aborted) {
      if (await this.follow()) wait = RETRY_FIRST_MS;
      await pause(wait, this.lifetime.signal);
      wait = Math.min(wait * 2, RETRY_MOST_MS);
    }
  }

  stop(): void {
    this.lifetime.abort();
    this.rule = null;
  }

  /** Reads one stream to its end; true when it said the rule at least once. */
  private async follow(): Promise<boolean> {
    const silence = new AbortController();
    const signal = AbortSignal.any([this.lifetime.signal, silence.signal]);
    let timer = setTimeout(() => silence.abort(), RULE_LASTS_MS);
    let told = false;
    this.rule = null;
    try {
      const stream = await before(signal, this.options.open(signal));
      const messages = stream[Symbol.asyncIterator]();
      for (;;) {
        // A stream that ignores its signal must not hold a dead link open.
        const next = await before(signal, messages.next());
        if (next.done) break;
        const message = messageSchema.safeParse(next.value);
        // What cannot be read may be a rule this version does not know.
        if (!message.success) throw new Error("The workspace sent something unknown");
        if (message.data.type === "rule") {
          this.rule = { value: message.data.value, at: this.now() };
          told = true;
          clearTimeout(timer);
          timer = setTimeout(() => silence.abort(), RULE_LASTS_MS);
        } else await before(signal, this.refuse(message.data));
      }
    } catch (error) {
      if (!this.lifetime.signal.aborted)
        this.options.log(`device link: ended (${error instanceof Error ? error.name : "unknown"})`);
    } finally {
      clearTimeout(timer);
      this.rule = null;
      silence.abort();
    }
    return told;
  }

  private async refuse(request: DeviceRequest): Promise<void> {
    // The method alone: a command, a file name or a grant never reaches a log.
    this.options.log(`device link: refused ${request.method}`);
    await this.options.answer({
      id: request.id,
      error: { code: REFUSED, message: this.refusal() },
    });
  }

  private refusal(): string {
    const { rule } = this;
    const age = rule ? this.now() - rule.at : null;
    // A clock set back makes the age negative, which says as little as a rule too old.
    if (!rule || age === null || age < 0 || age >= RULE_LASTS_MS)
      return "This computer does not know the workspace's rule on where Bots work";
    if (rule.value !== ALLOWED) return "The workspace's rule keeps Bots off this computer";
    return "This computer has not allowed this Bot";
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
