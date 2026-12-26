import type { ChatEvent } from "../schemas/chat";

/** One chat as a key: a Bot's topic, or its Bot Chat without one. */
export const chatKey = (botId: string, topic: string | null) => JSON.stringify([botId, topic]);

/** A person's own place in one chat as a key. */
export const readerKey = (botId: string, topic: string | null, userId: string) =>
  `${chatKey(botId, topic)}\n${userId}`;

/** A desk that watches the turns of chats and tells whoever listens under a key what came of one. */
export abstract class TurnDesk<Told> {
  private readonly followed = new Set<string>();
  private readonly listeners = new Map<string, Set<(told: Told) => void>>();

  abstract observeTurn(botId: string, topic: string | null): (event: ChatEvent) => void;

  /** Follows a chat's turns for the server's lifetime; a chat followed already is left as it is. */
  follow(
    botId: string,
    topic: string | null,
    live: { observe(observer: (event: ChatEvent) => void): unknown },
  ): void {
    const key = chatKey(botId, topic);
    if (this.followed.has(key)) return;
    this.followed.add(key);
    live.observe(this.observeTurn(botId, topic));
  }

  protected listen(key: string, listener: (told: Told) => void): () => void {
    const set = this.listeners.get(key) ?? new Set();
    this.listeners.set(key, set.add(listener));
    return () => {
      set.delete(listener);
      if (set.size === 0 && this.listeners.get(key) === set) this.listeners.delete(key);
    };
  }

  protected heard(key: string): boolean {
    return this.listeners.has(key);
  }

  protected tell(key: string, told: Told): void {
    for (const listener of this.listeners.get(key) ?? []) listener(told);
  }
}
