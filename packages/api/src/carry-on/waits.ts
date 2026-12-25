import type { Database } from "@novogent/db";

/** A chat whose Bot goes on by itself at `until` (ms) with the reply it owes `userId`. */
interface Wait {
  userId: string;
  botId: string;
  until: number;
}

interface Waits {
  byChat: Map<string, Wait>;
  followers: Set<() => void>;
}

const registries = new WeakMap<Database, Waits>();

function waitsOf(db: Database): Waits {
  let waits = registries.get(db);
  if (!waits) {
    waits = { byChat: new Map(), followers: new Set() };
    registries.set(db, waits);
  }
  return waits;
}

/** Sets or clears (null) the wait of a chat, and tells every open roster when that changes it. */
export function setWait(db: Database, chat: string, wait: Wait | null): void {
  const { byChat, followers } = waitsOf(db);
  if (byChat.get(chat)?.until === wait?.until) return;
  if (wait) byChat.set(chat, wait);
  else byChat.delete(chat);
  for (const heard of followers) heard();
}

/** When each Bot goes on with a reply it owes the person: its earliest wait, by Bot id. */
export function waitsFor(db: Database, userId: string): Map<string, number> {
  const earliest = new Map<string, number>();
  for (const wait of waitsOf(db).byChat.values())
    if (wait.userId === userId)
      earliest.set(wait.botId, Math.min(wait.until, earliest.get(wait.botId) ?? wait.until));
  return earliest;
}

/** Hears every change of the waits; returns the stop. */
export function followWaits(db: Database, heard: () => void): () => void {
  const { followers } = waitsOf(db);
  followers.add(heard);
  return () => void followers.delete(heard);
}
