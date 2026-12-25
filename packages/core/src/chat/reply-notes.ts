import type { ReplyNote } from "@novogent/api/schemas/memory";

import type { RoomEntry } from "../groups/room.ts";
import type { TimelineEntry } from "./timeline.ts";
import { entryEnd } from "./timeline.ts";

/** One reply of a Bot in time, and when what it answers was written. */
export interface ReplySpan {
  id: string;
  botId: string;
  asked: number | null;
  /** When it ended; null while it is written. */
  end: number | null;
}

/** What stands about memory under one reply. */
export interface NotesOfReply {
  used: Extract<ReplyNote, { kind: "used" }> | null;
  wrote: Extract<ReplyNote, { kind: "wrote" }>[];
}

/** The replies of a chat with one Bot, oldest first. */
export function chatReplies(entries: readonly TimelineEntry[], botId: string): ReplySpan[] {
  let asked: number | null = null;
  const out: ReplySpan[] = [];
  for (const entry of entries) {
    if (entry.kind === "turn")
      out.push({ id: entry.id, botId, asked, end: entry.live ? null : entryEnd(entry) });
    else if (entry.kind !== "time" && entry.kind !== "learned") asked = entryEnd(entry) ?? asked;
  }
  return out;
}

/** The replies of a group, oldest first. */
export function roomReplies(entries: readonly RoomEntry[]): ReplySpan[] {
  let asked: number | null = null;
  const out: ReplySpan[] = [];
  for (const entry of entries) {
    if (entry.kind === "person" || entry.kind === "routine") asked = entry.at;
    if (entry.kind !== "section") continue;
    for (const turn of entry.turns)
      out.push({
        id: turn.id,
        botId: entry.botId,
        asked,
        end: turn.live ? null : (turn.endedAt ?? turn.startedAt),
      });
  }
  return out;
}

/** Hermes dates a stored message to the second, so a reply may read as ended before its last step. */
const STAMP_MS = 1000;

/**
 * The notes under each reply, by the reply's entry id. A Bot recalls just before it answers, so what
 * it was given stands under the first reply that ends after it, the newest recall when a message
 * before got no reply. A change stands under the reply it was made in, or under the one before when
 * the next message was written only later.
 */
export function notesByReply(
  replies: readonly ReplySpan[],
  notes: readonly ReplyNote[],
): Map<string, NotesOfReply> {
  const out = new Map<string, NotesOfReply>();
  const under = (reply: ReplySpan): NotesOfReply => {
    const known = out.get(reply.id) ?? { used: null, wrote: [] };
    out.set(reply.id, known);
    return known;
  };
  for (const note of notes) {
    const own = replies.filter((reply) => reply.botId === note.botId);
    const at = own.findIndex((reply) => reply.end === null || reply.end + STAMP_MS >= note.at);
    if (note.kind === "used") {
      const reply = own[at];
      if (reply) under(reply).used = note;
      continue;
    }
    const next = own[at];
    const later = next && next.asked !== null && next.asked > note.at;
    const reply = next && !later ? next : at < 0 ? own.at(-1) : own[at - 1];
    if (reply) under(reply).wrote.push(note);
  }
  return out;
}

/**
 * The chat's last reply with the person's own message it answers, when sending that message again
 * loses nothing: it holds only words, and nothing but this reply came after it.
 */
export function answerableAgain(
  entries: readonly TimelineEntry[],
  own: (entry: Extract<TimelineEntry, { kind: "user" }>) => boolean,
): { reply: string; rowId: number; text: string } | null {
  let reply: string | null = null;
  for (let index = entries.length - 1; index >= 0; index--) {
    const entry = entries[index];
    if (!entry || entry.kind === "time" || entry.kind === "learned") continue;
    if (entry.kind === "turn") {
      if (entry.live) return null;
      reply ??= entry.id;
      continue;
    }
    if (entry.kind !== "user" || reply === null || entry.pending || entry.rowId === null)
      return null;
    if (entry.attachments.length > 0 || entry.note || !entry.text.trim() || !own(entry))
      return null;
    return { reply, rowId: entry.rowId, text: entry.text };
  }
  return null;
}
