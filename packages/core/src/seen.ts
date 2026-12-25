import type { AppRouterClient } from "@novogent/api/routers/index";
import { MARKED_UNREAD, type ReadMark, type SeenMarks } from "@novogent/api/schemas/seen";

import { followLive } from "./live-feed.ts";

/** Marks one call takes, as the server allows. */
const BATCH = 500;

/** The server's marks with those of this device it does not show yet. */
export function mergeMarks(server: SeenMarks, own: ReadonlyMap<string, number>): SeenMarks {
  if (own.size === 0) return server;
  const next = { ...server };
  for (const [chat, seen] of own)
    next[chat] = seen === MARKED_UNREAD ? seen : Math.max(next[chat] ?? seen, seen);
  return next;
}

/**
 * How far the person read each conversation. The server holds the marks and sends them with the live
 * stream; a change made here shows at once and is written behind it, one call at a time, so a read
 * and an unread of the same conversation land in the order they were made.
 */
export class SeenStore {
  private server: SeenMarks | null = null;
  private marks: SeenMarks | null = null;
  /** Changes of this device on their way to the server. */
  private readonly own = new Map<string, number>();
  /** Those of them the server did not take, and whether the conversation was only met. */
  private readonly unsent = new Map<string, boolean>();
  private readonly listeners = new Set<() => void>();
  private release: (() => void) | null = null;
  private writes: Promise<void> = Promise.resolve();

  private readonly client: AppRouterClient;

  constructor(client: AppRouterClient) {
    this.client = client;
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    this.release ??= followLive(this.client, (signal) => {
      if (signal.type === "open") this.resend();
      if (signal.type !== "seen") return;
      this.server = signal.marks;
      this.show();
    });
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size > 0) return;
      this.release?.();
      this.release = null;
      // Whoever signs in next brings their own.
      this.server = this.marks = null;
      this.own.clear();
      this.unsent.clear();
    };
  };

  readonly current = (): SeenMarks | null => this.marks;

  /** The person looked at the conversation as it stood at `at`. */
  read(chat: string, at: number): void {
    if ((this.marks?.[chat] ?? MARKED_UNREAD - 1) >= at) return;
    this.send([{ chat, at }], false);
  }

  /** Conversations met for the first time start as read, unless another device read them already. */
  meet(met: readonly { chat: string; at: number }[]): void {
    const marks = met.filter(({ chat }) => this.marks?.[chat] === undefined).slice(0, BATCH);
    if (!this.marks || marks.length === 0) return;
    this.send(marks, true);
  }

  /** Sets the conversation back to unread on every device until it is opened again. */
  unread(chat: string): Promise<void> {
    return this.write([[chat, MARKED_UNREAD]], () => this.client.seen.unread({ chat }));
  }

  private send(marks: ReadMark[], met: boolean): void {
    this.write(
      marks.map(({ chat, at }) => [chat, at]),
      () => this.client.seen.read(met ? { marks, met } : { marks }),
    ).catch(() => {
      for (const { chat, at } of marks) if (this.own.get(chat) === at) this.unsent.set(chat, met);
    });
  }

  /** Once the server is reached again it gets what it did not take, so other devices hear of it. */
  private resend(): void {
    for (const met of [false, true]) {
      const marks = [...this.unsent].flatMap(([chat, was]) => {
        const at = this.own.get(chat);
        return was === met && at !== undefined ? [{ chat, at }] : [];
      });
      if (marks.length > 0) this.send(marks.slice(0, BATCH), met);
    }
  }

  private write(marks: [string, number][], send: () => Promise<unknown>): Promise<void> {
    for (const [chat, seen] of marks) {
      this.own.set(chat, seen);
      this.unsent.delete(chat);
    }
    this.show();
    const sent = this.writes.then(send);
    const settled = () => {
      for (const [chat, seen] of marks)
        if (this.own.get(chat) === seen) {
          this.own.delete(chat);
          // Until the stream brings it, the written mark stands in for the server's.
          if (this.server) this.server = { ...this.server, [chat]: seen };
        }
    };
    this.writes = sent.then(settled, () => {
      // What was read here stays read for this visit; a mark by hand that did not hold comes off.
      for (const [chat, seen] of marks)
        if (seen === MARKED_UNREAD && this.own.get(chat) === seen) this.own.delete(chat);
      this.show();
    });
    return sent.then(() => undefined);
  }

  private show(): void {
    if (this.server) this.marks = mergeMarks(this.server, this.own);
    for (const listener of this.listeners) listener();
  }
}
