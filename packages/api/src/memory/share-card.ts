import { createHash } from "node:crypto";

import { readSharedOne } from "@novogent/auth/shared-conversations";
import type { Database } from "@novogent/db";
import { memoryShare } from "@novogent/db/schema/memory-shares";
import { MemoryRefusal, memoryKey, type CallSession, type MemoryService } from "@novogent/memory";
import { ORPCError } from "@orpc/server";
import { eq } from "drizzle-orm";

import { accessOf } from "../access/access";
import {
  cardRevision,
  consumeRevision,
  requestKey,
  requestState,
  storedCall,
  type RequestChat,
  type SignedInContext,
} from "../request-card";
import { memoryShareArgs, type ShareAsk, type ShareOutcome } from "../schemas/memory-shares";
import { dropOwnNote, inCharge, shareable, shareSentence, sharesChanged } from "./sharing";
import { writesNow } from "./writes";

// The card of a Bot's `memory_share` question (ADR-026): read and answered from the person's own
// device. The question comes from the chat's stored rows, never from the client.

type Row = typeof memoryShare.$inferSelect;

interface CardAt {
  botId: string;
  topic?: string | null | undefined;
  callId: string;
}

/** The card's question, and the row that keeps its answer; null when the chat holds no such call. */
async function questionAt(context: SignedInContext, chat: RequestChat, at: CardAt) {
  // Others read a shared topic, so nothing said in it is one person's to share.
  if (at.topic && (await readSharedOne(context.db, at.topic))) return null;
  const stored = await storedCall(chat, at.callId, "memory_share", memoryShareArgs, () => null);
  if (!stored) return null;
  const { fact, memory } = stored.args;
  const person = context.session.user.id;
  const id = createHash("sha256")
    .update(JSON.stringify([chat.key, person, at.callId, fact, memory]))
    .digest("hex");
  const [row] = await context.db.select().from(memoryShare).where(eq(memoryShare.id, id)).limit(1);
  return { stored, id, row };
}

async function outcomeOf(db: Database, row: Row): Promise<ShareOutcome> {
  if (row.state !== "kept") return row.state;
  const write = row.change ? (await writesNow(db, [row.change])).get(row.change) : undefined;
  return write?.current ? "shared" : "removed";
}

/** The person's rights and their conversation as the memory service takes it. */
async function answering(context: SignedInContext) {
  const access = await accessOf(context);
  if (!access?.person) throw new ORPCError("UNAUTHORIZED");
  const { person } = access;
  const session: CallSession = {
    id: null,
    behind: { kind: "person", userId: person.id, owner: access.owner },
  };
  return { access, person, session };
}

/** A question as its card shows it. */
export async function readShare(
  context: SignedInContext,
  chat: RequestChat,
  memory: MemoryService | null,
  at: CardAt,
): Promise<ShareAsk> {
  const { db } = context;
  const question = await questionAt(context, chat, at);
  if (!question) return { state: "missing" };
  const { stored, row } = question;
  if (row) return { state: "answered", outcome: await outcomeOf(db, row) };
  if (!memory) return { state: "missing" };
  const { access, person, session } = await answering(context);
  try {
    const place = { botId: at.botId, session };
    const { ref, replaces } = await shareable(db, memory, access, place, stored.args);
    const key = memoryKey(ref);
    return {
      state: "waiting",
      revision: cardRevision(chat, at.callId, stored, person),
      text: stored.args.fact,
      memory: key,
      until: stored.args.until || null,
      replaces: replaces?.text ?? null,
      decides: inCharge(access, key),
    };
  } catch (error) {
    if (error instanceof MemoryRefusal) return { state: "missing" };
    throw error;
  }
}

/**
 * The person's answer. A no keeps the sentence theirs. A yes shares it, except where it contradicts
 * a fact the person is not in charge of: that one holds until somebody in charge chooses.
 */
export async function answerShare(
  context: SignedInContext,
  chat: RequestChat,
  memory: MemoryService,
  input: CardAt & { revision: string; share: boolean },
): Promise<ShareOutcome> {
  const { db } = context;
  const { sending } = requestState(chat, context);
  const held = requestKey(chat, input.callId);
  if (sending.has(held))
    throw new ORPCError("CONFLICT", { message: "Another answer is being saved." });
  sending.add(held);
  try {
    const question = await questionAt(context, chat, input);
    if (!question) throw new ORPCError("NOT_FOUND", { message: "This chat holds no such card." });
    const { stored, id, row } = question;
    if (row) return await outcomeOf(db, row);
    const { access, person, session } = await answering(context);
    const place = { botId: input.botId, session };
    const { ref, replaces } = await shareable(db, memory, access, place, stored.args);
    consumeRevision(chat, input.callId, stored, person, input.revision);
    const key = memoryKey(ref);
    const text = stored.args.fact;
    const until = stored.args.until || null;
    const now = new Date();
    const kept = { id, memory: key, userId: person.id, createdAt: now };
    if (!input.share) {
      await db.insert(memoryShare).values({ ...kept, state: "private", seenAt: now });
      return "private";
    }
    if (replaces && !inCharge(access, key)) {
      await db.insert(memoryShare).values({
        ...kept,
        text,
        until,
        replacesId: replaces.id,
        replacesText: replaces.text,
        state: "waiting",
      });
      sharesChanged(db);
      return "waiting";
    }
    const change = await shareSentence(db, memory, person.id, { ref, text, until, replaces });
    const seenAt = inCharge(access, key) ? now : null;
    await db.insert(memoryShare).values({ ...kept, text, until, state: "kept", change, seenAt });
    sharesChanged(db);
    await dropOwnNote(db, memory, { botId: input.botId, session, userId: person.id, text });
    return "shared";
  } finally {
    sending.delete(held);
  }
}
