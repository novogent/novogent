import { randomUUID } from "node:crypto";

import { DEVICE_REFUSED, DeviceRefused } from "@novogent/hermes";

import type { DeviceAnswer, DeviceMessage, OpenDeviceLink } from "../schemas/devices";

/** Unread bytes a computer may leave; past it a request fails instead of filling the server. */
const UNREAD_BYTES = 16 << 20;
const UNREAD_MESSAGES = 64;
/** A rule nobody read for this long: the app counts it as gone by then as well. */
const UNREAD_RULE_MS = 30_000;

type Without<T, Key extends string> = T extends unknown ? Omit<T, Key> : never;
/** A message that waits for an answer, before the link gives it its ID. */
export type Question = Without<Exclude<DeviceMessage, { type: "rule" | "over" }>, "id">;

interface Waiting {
  resolve: (result: Record<string, unknown>) => void;
  reject: (error: Error) => void;
}

/** Whose link it is, taken from the sign-in that opened it and never from a message. */
export interface LinkOwner extends OpenDeviceLink {
  userId: string;
  sessionId: string;
}

/**
 * One computer's stream. An iterator of its own rather than a generator: a generator that waits for
 * its next message only hears that it was closed once that message arrives.
 */
export class DeviceLink implements AsyncIteratorObject<DeviceMessage, void> {
  private readonly lifetime = new AbortController();
  private readonly unread: { message: DeviceMessage; bytes: number; at: number }[] = [];
  private bytes = 0;
  private reader: ((next: IteratorResult<DeviceMessage, void>) => void) | null = null;
  private readonly waiting = new Map<string, Waiting>();

  constructor(readonly owner: LinkOwner) {}

  /** Aborts once the computer can no longer be asked. */
  get closed(): AbortSignal {
    return this.lifetime.signal;
  }

  /** Says the rule in force. An unread earlier one is replaced, so the newest is what is read. */
  rule(rule: Omit<Extract<DeviceMessage, { type: "rule" }>, "type">): void {
    const held = this.unread.find(({ message }) => message.type === "rule");
    if (held && Date.now() - held.at >= UNREAD_RULE_MS) return this.close();
    if (held) held.message = { type: "rule", ...rule };
    else this.push({ type: "rule", ...rule });
  }

  /** Asks this computer and nobody else. `signal` and `within` give up; the answer then goes nowhere. */
  async ask(
    question: Question,
    { within, signal }: { within: number; signal?: AbortSignal },
  ): Promise<Record<string, unknown>> {
    signal?.throwIfAborted();
    const id = randomUUID();
    const { promise, resolve, reject } = Promise.withResolvers<Record<string, unknown>>();
    const stop = () => reject(signal?.reason);
    const timer = setTimeout(() => reject(new Error("The computer did not answer")), within);
    signal?.addEventListener("abort", stop, { once: true });
    this.waiting.set(id, { resolve, reject });
    try {
      if (!this.push({ ...question, id }))
        throw new Error("The computer does not take more requests");
      return await promise;
    } finally {
      this.waiting.delete(id);
      this.unsend(id);
      clearTimeout(timer);
      signal?.removeEventListener("abort", stop);
    }
  }

  /** Ends a command without waiting for the computer to say so. */
  tell(question: Question): void {
    this.push({ ...question, id: randomUUID() });
  }

  /** Says that a mark's turn is over, so that nothing it asked stays open on the computer. */
  over(turn: string): void {
    this.push({ type: "over", turn });
  }

  /** Takes an answer to a question this link asked; false for any other. */
  answer(given: DeviceAnswer): boolean {
    const waiting = this.waiting.get(given.id);
    if (!waiting) return false;
    this.waiting.delete(given.id);
    if ("result" in given) waiting.resolve(given.result);
    else
      waiting.reject(
        given.error.code === DEVICE_REFUSED
          ? new DeviceRefused(given.error.message)
          : new Error("The computer could not do this"),
      );
    return true;
  }

  close(): void {
    if (this.closed.aborted) return;
    this.lifetime.abort();
    this.unread.length = 0;
    this.bytes = 0;
    this.reader?.({ done: true, value: undefined });
    this.reader = null;
    for (const { reject } of this.waiting.values())
      reject(new DeviceRefused("The computer is not connected any more"));
    this.waiting.clear();
  }

  /** Takes back a question nobody read yet, so given up it never starts anything. */
  private unsend(id: string): void {
    const at = this.unread.findIndex(({ message }) => "id" in message && message.id === id);
    const [held] = at === -1 ? [] : this.unread.splice(at, 1);
    if (held) this.bytes -= held.bytes;
  }

  private push(message: DeviceMessage): boolean {
    if (this.closed.aborted) return false;
    if (this.reader) {
      const read = this.reader;
      this.reader = null;
      read({ done: false, value: message });
      return true;
    }
    const bytes = Buffer.byteLength(JSON.stringify(message));
    const urgent =
      message.type === "rule" ||
      message.type === "over" ||
      (message.type === "request" && message.method === "device.cancel");
    const full = this.bytes + bytes > UNREAD_BYTES || this.unread.length >= UNREAD_MESSAGES;
    if (full && !urgent) return false;
    this.unread.push({ message, bytes, at: Date.now() });
    this.bytes += bytes;
    return true;
  }

  next(): Promise<IteratorResult<DeviceMessage, void>> {
    if (this.closed.aborted) return Promise.resolve({ done: true, value: undefined });
    const next = this.unread.shift();
    if (next) {
      this.bytes -= next.bytes;
      return Promise.resolve({ done: false, value: next.message });
    }
    return new Promise((resolve) => {
      this.reader = resolve;
    });
  }

  return(): Promise<IteratorResult<DeviceMessage, void>> {
    this.close();
    return Promise.resolve({ done: true, value: undefined });
  }

  [Symbol.asyncIterator](): this {
    return this;
  }

  [Symbol.asyncDispose](): Promise<void> {
    this.close();
    return Promise.resolve();
  }
}
