import { openAccount } from "@novogent/auth/people";
import type { Database } from "@novogent/db";
import { userAppearance } from "@novogent/db/schema/appearance";
import { user } from "@novogent/db/schema/auth";
import { and, eq } from "drizzle-orm";

import { BindingError } from "../company/bindings";
import { runMessage } from "../company/chat-dispatch";
import type { CompanySource } from "../company/installations";
import type { ChatEvent } from "../schemas/chat";
import { readSuggestion, suggestPrompt } from "./prompt";

// After a finished reply, the person who asked for it and has the chat open may see one likely next
// message in their empty box. The chat's own agent writes it as a side question, so it costs a
// short call each time and runs only for those who turned it on.

export interface SuggestionSources {
  /** Who the person is, when they turned suggestions on; null otherwise. */
  person(userId: string): Promise<{ name: string; language: string | null } | null>;
  /** Asks a chat's own agent a side question; null when it gave no answer. */
  ask(botId: string, topic: string | null, text: string): Promise<string | null>;
}

type Suggested = (text: string) => void;

interface Chat {
  /** When its newest turn began; a suggestion written for an older one is dropped. */
  startedAt: number;
  /** The reply already asked about: every open stream of a chat tells of the same end. */
  askedFor: number | null;
  /** Helpers and background requests still at work. */
  working: Set<string>;
  asks: Set<string>;
  shown: { userId: string; text: string } | null;
}

const chatKey = (botId: string, topic: string | null) => JSON.stringify([botId, topic]);

export class SuggestionDesk {
  private readonly followed = new Set<string>();
  private readonly chats = new Map<string, Chat>();
  private readonly listeners = new Map<string, Set<Suggested>>();

  constructor(private readonly sources: SuggestionSources) {}

  /** Follows a chat's turns for the server's lifetime; a chat followed already is left as it is. */
  follow(
    botId: string,
    topic: string | null,
    live: { observe(observer: (event: ChatEvent) => void): () => void },
  ): void {
    const key = chatKey(botId, topic);
    if (this.followed.has(key)) return;
    this.followed.add(key);
    live.observe(this.observeTurn(botId, topic));
  }

  observeTurn(botId: string, topic: string | null) {
    const chat = this.chat(botId, topic);
    let by: string | null = null;
    return (event: ChatEvent) => {
      switch (event.type) {
        case "turn.start":
          by = event.by?.id ?? null;
          chat.startedAt = event.at;
          chat.shown = null;
          chat.asks.clear();
          return;
        case "ask.open":
          chat.asks.add(event.ask.id);
          return;
        case "ask.close":
          chat.asks.delete(event.id);
          return;
        case "helper":
        case "background":
          if (event.status === "queued" || event.status === "running") chat.working.add(event.id);
          else chat.working.delete(event.id);
          return;
        case "turn.end": {
          const userId = by?.startsWith("person:") ? by.slice("person:".length) : null;
          by = null;
          if (userId && event.status === "complete" && event.assistantRowId !== undefined)
            void this.afterReply(botId, topic, userId, event.assistantRowId).catch(() => undefined);
        }
      }
    };
  }

  /** Hears the message suggested to a person in a chat; only a chat somebody has open is asked. */
  subscribe(botId: string, topic: string | null, userId: string, listener: Suggested): () => void {
    const key = `${chatKey(botId, topic)}\n${userId}`;
    const set = this.listeners.get(key) ?? new Set();
    this.listeners.set(key, set.add(listener));
    return () => {
      set.delete(listener);
      if (set.size === 0 && this.listeners.get(key) === set) this.listeners.delete(key);
    };
  }

  /** What stands in the person's box now, for a chat opened again. */
  current(botId: string, topic: string | null, userId: string): string | null {
    const shown = this.chats.get(chatKey(botId, topic))?.shown;
    return shown?.userId === userId ? shown.text : null;
  }

  async afterReply(botId: string, topic: string | null, userId: string, rowId: number) {
    const chat = this.chat(botId, topic);
    const key = `${chatKey(botId, topic)}\n${userId}`;
    if (chat.askedFor === rowId || chat.working.size > 0 || chat.asks.size > 0) return;
    if (!this.listeners.has(key)) return;
    chat.askedFor = rowId;
    const { startedAt } = chat;
    const person = await this.sources.person(userId);
    if (!person) return;
    const answer = await this.sources.ask(botId, topic, suggestPrompt(person));
    const text = answer ? readSuggestion(answer) : null;
    if (!text || chat.startedAt !== startedAt) return;
    chat.shown = { userId, text };
    for (const listener of this.listeners.get(key) ?? []) listener(text);
  }

  private chat(botId: string, topic: string | null): Chat {
    const key = chatKey(botId, topic);
    let chat = this.chats.get(key);
    if (!chat) {
      chat = { startedAt: 0, askedFor: null, working: new Set(), asks: new Set(), shown: null };
      this.chats.set(key, chat);
    }
    return chat;
  }
}

const desks = new WeakMap<Database, SuggestionDesk>();

export function suggestionDesk({ db, hermes, installations }: CompanySource): SuggestionDesk {
  const known = desks.get(db);
  if (known) return known;
  const desk = new SuggestionDesk({
    async person(userId) {
      const [row] = await db
        .select({ name: user.name, language: userAppearance.language })
        .from(user)
        .innerJoin(userAppearance, eq(userAppearance.userId, user.id))
        .where(and(eq(user.id, userId), openAccount, eq(userAppearance.suggestNext, true)));
      return row ?? null;
    },
    async ask(botId, topic, text) {
      const result = await runMessage({ db, hermes, installations }, botId, {
        op: "lookout",
        topic,
        text,
      });
      if (result.op !== "lookout") throw new BindingError("mismatch");
      return result.text;
    },
  });
  desks.set(db, desk);
  return desk;
}
