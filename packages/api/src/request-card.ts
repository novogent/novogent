import { createHash, randomUUID } from "node:crypto";

import { storedToolCall, type TranscriptPage, type TranscriptRow } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import type { z } from "zod";

import type { ScanLook } from "./bot-calls";
import type { Context, Person, ServerContext } from "./context";
import type { ScanEnd } from "./schemas/scan-requests";
import type { OfferAnswer } from "./schemas/settings-offers";

// A Bot's request in a chat and the card a person answers it with: its call is read from the chat's
// stored rows, and a card answers only the request it was shown for.

/**
 * The chat a Bot's request was made in (for a secret, for a scan), as its card's server side reads
 * it and writes to it.
 */
export interface RequestChat {
  db: ServerContext["db"];
  /** What tells this chat from every other in the company. */
  key: string;
  /** A replacement socket must issue its own card before it can accept values. */
  connection?: string;
  /** One page of the chat's stored rows, the newest page first. */
  read(cursor?: string): Promise<TranscriptPage>;
  /**
   * Starts the turn that tells the Bot how it went, written in the name of the person who answered:
   * the turn runs with their rights, and its stored row is what marks the request answered.
   */
  tell(text: string): Promise<void>;
  /** The installation's own origins, which a card does not name as where a value goes. */
  origins: readonly string[];
}

/** The context of a person's own call from their device, which a card's answer runs with. */
export type SignedInContext = Context & { session: NonNullable<Context["session"]> };

/** How far back a request's call is looked for: pages of the chat's newest rows. */
const REQUEST_PAGES = 5;

/** A Bot's request as a chat's stored rows hold it: the call's arguments and its last answer. */
export interface StoredCall<A, E> {
  args: A;
  row: number | null;
  /** When the call was made, which tells it from an earlier call a provider gave the same id. */
  at: number | null;
  /** The last answer to it, from the turn that told the Bot; null while none was given. */
  answer: E | null;
}

/**
 * The call of `tool` a call id names in a chat's stored rows, read with `args`, and the newest
 * answer `answerOf` finds for it; null when the chat holds no such call.
 */
export async function storedCall<A, E extends { call: string }>(
  chat: RequestChat,
  callId: string,
  tool: string,
  args: z.ZodType<A>,
  answerOf: (row: TranscriptRow) => E | null,
): Promise<StoredCall<A, E> | null> {
  let cursor: string | undefined;
  let answer: E | null = null;
  for (let page = 0; page < REQUEST_PAGES; page += 1) {
    const got = await chat.read(cursor);
    // Newest first: a provider that repeats a call id means its latest call, and an answer met on
    // the way back to a call is that call's.
    for (const row of got.rows.toReversed()) {
      const reported = answerOf(row);
      if (reported?.call === callId) answer ??= reported;
      const made = storedToolCall(row);
      if (made?.id !== callId || made.name !== tool) continue;
      const read = args.safeParse(made.args);
      return read.success
        ? { args: read.data, row: row.row_id ?? null, at: row.timestamp ?? null, answer }
        : null;
    }
    if (!got.nextCursor) break;
    cursor = got.nextCursor;
  }
  return null;
}

// Hermes stores the answer only after the current turn. Keep accepted answers and scan outcomes
// until the chat records them, and prevent concurrent submissions of the same request.
function newRequestState() {
  return {
    settling: new Set<string>(),
    sending: new Set<string>(),
    revisions: new Map<string, string>(),
    starting: new Set<string>(),
    following: new Map<string, () => ReturnType<ScanLook>>(),
    endings: new Map<string, ScanEnd>(),
    offers: new Map<string, OfferAnswer["outcome"]>(),
  };
}

const requests = new WeakMap<RequestChat["db"], ReturnType<typeof newRequestState>>();

export function requestState({ db }: RequestChat, context?: SignedInContext) {
  if (context && context.db !== db) throw new ORPCError("FORBIDDEN");
  let state = requests.get(db);
  if (!state) {
    state = newRequestState();
    requests.set(db, state);
  }
  return state;
}

export const requestKey = (
  chat: RequestChat,
  callId: string,
  stored?: StoredCall<unknown, unknown>,
) =>
  createHash("sha256")
    .update(JSON.stringify([chat.key, callId, stored?.row, stored?.at, stored?.args]))
    .digest("hex");

// Providers can reuse a tool call ID. Never apply values from an older card to a different
// action, target or chat. Eviction or a server restart requires reading the card again.
function viewerKey(
  chat: RequestChat,
  callId: string,
  stored: StoredCall<unknown, unknown>,
  person: Person,
) {
  return JSON.stringify([requestKey(chat, callId, stored), chat.connection, person.id]);
}

export function cardRevision(
  chat: RequestChat,
  callId: string,
  stored: StoredCall<unknown, unknown>,
  person: Person,
) {
  const { revisions } = requestState(chat);
  const key = viewerKey(chat, callId, stored, person);
  const current = revisions.get(key);
  if (current) return current;
  const revision = randomUUID();
  revisions.set(key, revision);
  if (revisions.size > 4096) {
    const oldest = revisions.keys().next();
    if (!oldest.done) revisions.delete(oldest.value);
  }
  return revision;
}

export function consumeRevision(
  chat: RequestChat,
  callId: string,
  stored: StoredCall<unknown, unknown>,
  person: Person,
  expected: string,
) {
  const { revisions } = requestState(chat);
  const key = viewerKey(chat, callId, stored, person);
  if (!expected || revisions.get(key) !== expected)
    throw new ORPCError("CONFLICT", { message: "Read the current request before answering it." });
  revisions.delete(key);
}
