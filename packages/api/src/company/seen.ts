import type { Database } from "@novogent/db";
import { chatSeen } from "@novogent/db/schema/seen";
import { eq, sql } from "drizzle-orm";

import { MARKED_UNREAD, type ReadMark, type SeenMarks } from "../schemas/seen";

/**
 * How far each person read their conversations, so an open app on any of their devices shows the
 * same dots. Only their own sign-in reads or writes it, and no Bot hears of it.
 */
export class SeenDesk {
  private readonly listeners = new Set<(userId: string) => void>();

  constructor(private readonly db: Database) {}

  /** Calls `listener` with the person whose marks changed. */
  subscribe(listener: (userId: string) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  async all(userId: string): Promise<SeenMarks> {
    const rows = await this.db.select().from(chatSeen).where(eq(chatSeen.userId, userId));
    return Object.fromEntries(rows.map(({ chat, seen }) => [chat, seen]));
  }

  /** Moves the marks forward; `met` only adds the conversations that have none yet. */
  async read(userId: string, marks: readonly ReadMark[], met = false): Promise<void> {
    const rows = marks.map(({ chat, at }) => ({ userId, chat, seen: at }));
    const insert = this.db.insert(chatSeen).values(rows);
    // A mark set back by hand is below every other, so opening the conversation clears it.
    const written = met
      ? await insert.onConflictDoNothing().returning({ chat: chatSeen.chat })
      : await insert
          .onConflictDoUpdate({
            target: [chatSeen.userId, chatSeen.chat],
            set: { seen: sql`max(${chatSeen.seen}, excluded.seen)` },
          })
          .returning({ chat: chatSeen.chat });
    if (written.length > 0) this.changed(userId);
  }

  /** Sets a conversation back to unread until the person opens it again. */
  async unread(userId: string, chat: string): Promise<void> {
    await this.db
      .insert(chatSeen)
      .values({ userId, chat, seen: MARKED_UNREAD })
      .onConflictDoUpdate({
        target: [chatSeen.userId, chatSeen.chat],
        set: { seen: MARKED_UNREAD },
      });
    this.changed(userId);
  }

  private changed(userId: string): void {
    for (const listener of this.listeners) listener(userId);
  }
}

const desks = new WeakMap<Database, SeenDesk>();

/** The one desk of the installation that owns `db`, so every open app hears a change. */
export function seenDesk(db: Database): SeenDesk {
  let desk = desks.get(db);
  if (!desk) desks.set(db, (desk = new SeenDesk(db)));
  return desk;
}
