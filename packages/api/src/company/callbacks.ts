import { kanban, routineHooks } from "@novogent/hermes";
import { z } from "zod";

import { streamFrom } from "../live/stream";
import { profileNameSchema } from "../schemas/bots";
import { platformIdSchema } from "../schemas/messaging";

export const hostTarget = z.strictObject({
  name: profileNameSchema,
  proof: z.string().regex(/^[0-9]+:[0-9]+:[0-9]+$/),
});

export const pluginRoute = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("tool"), name: z.string().min(1).max(100) }),
  z.strictObject({ kind: z.literal("memory"), op: z.string().min(1).max(100) }),
  z.strictObject({ kind: z.literal("actions") }),
  z.strictObject({ kind: z.literal("approval") }),
  z.strictObject({ kind: z.literal("reply") }),
]);
export type PluginRoute = z.infer<typeof pluginRoute>;

/** What Hermes started the turn for, when it was no message: its own ID of the routine or card. */
export const runSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("routine"), id: z.string().regex(routineHooks.JOB_ID) }),
  z.strictObject({ kind: z.literal("card"), id: z.string().regex(kanban.CARD_ID) }),
]);
export type Run = z.infer<typeof runSchema>;

/**
 * Who wrote the message that started the turn, to the Bot alone on a messaging app, as the plugin
 * reads it from Hermes. No model writes any of it.
 */
const senderSchema = z.strictObject({
  platform: platformIdSchema,
  /** The platform's own id, as Hermes keeps it on the session. */
  user: z.string().min(1).max(200),
  /** The id an owner names them by: WhatsApp's number behind an address that does not show it. */
  account: z.string().min(1).max(200),
});
export type Sender = z.infer<typeof senderSchema>;

export const pluginEnvelope = z.strictObject({
  event_id: z.uuidv4().optional(),
  session: z.string().min(1).max(200).nullish(),
  session_title: z.string().max(300).nullish(),
  /** Hermes's ID of the calling turn, and the routine or card it was started for. */
  turn: z.string().min(1).max(500).nullish(),
  run: runSchema.nullish(),
  sender: senderSchema.nullish(),
  args: z.record(z.string(), z.unknown()).default({}),
});

// The local grant never crosses the socket. Each route validates args with its own schema.
const invocation = pluginEnvelope.extend({ route: pluginRoute, target: hostTarget });
export type Invocation = z.infer<typeof invocation>;
// The plugin lets an action run for five minutes and waits thirty seconds for its result.
const PLUGIN_DEADLINE_MS = 330_000;
const order = z.number().int().positive();
export const callbackEvent = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("ready") }),
  z.strictObject({ kind: z.literal("call"), order, invocation }),
]);
export type CallbackEvent = z.infer<typeof callbackEvent>;
export const pluginAnswer = z.discriminatedUnion("ok", [
  z.strictObject({ ok: z.literal(true), body: z.record(z.string(), z.unknown()) }),
  z.strictObject({
    ok: z.literal(false),
    status: z.union([z.literal(403), z.literal(422), z.literal(503)]),
    error: z.string(),
  }),
]);
export type PluginAnswer = z.infer<typeof pluginAnswer>;
export const callbackReceipt = z.strictObject({ order, target: hostTarget, answer: pluginAnswer });
type Receipt = z.infer<typeof callbackReceipt>;

export const unavailable = (): PluginAnswer => ({
  ok: false,
  status: 503,
  error: "The company connection is unavailable. Check the result before trying again.",
});

type Pending = { target: Invocation["target"]; finish: (reply: PluginAnswer) => void };
type OpenListener = (
  send: (call: Invocation, signal: AbortSignal) => Promise<PluginAnswer>,
  signal: AbortSignal,
) => Promise<() => Promise<void>>;

/** One authenticated stream per connection. A closed stream cannot be rebound. */
export class PluginRelay {
  private operation: string | undefined;
  private sequence = 0;
  private readonly done = Promise.withResolvers<void>();

  closed() {
    return this.operation ? this.done.promise : Promise.resolve();
  }
  private readonly pending = new Map<number, Pending>();

  constructor(
    private readonly open: OpenListener,
    private readonly limit: number,
  ) {}

  answer(operation: string, receipt: Receipt) {
    const pending = this.pending.get(receipt.order);
    if (
      !pending ||
      this.operation !== operation ||
      pending.target.name !== receipt.target.name ||
      pending.target.proof !== receipt.target.proof
    )
      return false;
    pending.finish(receipt.answer);
    return true;
  }

  async *subscribe(operation: string, signal: AbortSignal): AsyncGenerator<CallbackEvent> {
    if (this.operation) throw new Error("Channel already bound");
    this.operation = operation;
    let emit: ((call: CallbackEvent) => void) | undefined;
    const queue = streamFrom<CallbackEvent>(
      (listener) => {
        emit = listener;
        return () => {
          emit = undefined;
        };
      },
      signal,
      [{ kind: "ready" }],
    );
    // Subscribe before publishing the local endpoint. The first call may arrive during startup.
    const initial = await queue.next();
    const send = async (call: Invocation, caller: AbortSignal) => {
      if (!emit || signal.aborted || caller.aborted || this.pending.size >= this.limit)
        return unavailable();
      const order = ++this.sequence;
      const reply = Promise.withResolvers<PluginAnswer>();
      const finish = (answer: PluginAnswer) => {
        this.pending.delete(order);
        reply.resolve(answer);
      };
      const cancel = () => finish(unavailable());
      const live = AbortSignal.any([signal, caller, AbortSignal.timeout(PLUGIN_DEADLINE_MS)]);
      live.addEventListener("abort", cancel, { once: true });
      this.pending.set(order, { target: call.target, finish });
      try {
        emit({ kind: "call", order, invocation: call });
        return await reply.promise;
      } finally {
        live.removeEventListener("abort", cancel);
        this.pending.delete(order);
      }
    };
    let close: (() => Promise<void>) | undefined;
    try {
      signal.throwIfAborted();
      close = await this.open(send, signal);
      signal.throwIfAborted();
      if (initial.done) throw new Error("Inactive channel");
      yield initial.value;
      yield* queue;
    } finally {
      emit = undefined;
      for (const pending of this.pending.values()) pending.finish(unavailable());
      try {
        await queue.return(undefined);
        await close?.();
      } finally {
        this.done.resolve();
      }
    }
  }
}
