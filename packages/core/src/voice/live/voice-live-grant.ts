// Third-party code under the MIT license, changed for Novogent: see THIRD_PARTY_NOTICES.md, "Live voice engines".
import type { LiveGrant, LiveGrantBody } from "@novogent/api/schemas/voice";

import type { LiveLine } from "./line.ts";
import type { LiveEngineMode, LiveHistoryMessage } from "./voice-live.ts";

/**
 * Session grants for the WebSocket live engines (Grok Voice, Gemini Live, ElevenLabs):
 * the short-lived token + server-built setup Hermes mints through the Novogent server.
 * Minting is the one network round trip a call start waits on besides the vendor
 * handshake, and it bills nothing, so the chat prewarms it when its call button shows
 * and the call takes the ready grant. A grant is single-use and is dropped once it is
 * older than the vendor lets a fresh token open a session.
 *
 * GPT-Live has nothing to prewarm: its session is created from the call's own
 * WebRTC offer, and creating it starts billing.
 */

interface CachedGrant {
  engine: LiveEngineMode;
  historyKey: string;
  mintedAt: number;
  promise: Promise<LiveGrant>;
}

/** How long a minted grant may wait for its call (inside each vendor's own window). */
export const GRANT_TTL_MS: Partial<Record<LiveEngineMode, number>> = {
  // Gemini: newSessionExpireTime is 2 minutes after minting.
  "gemini-live": 90_000,
  // xAI and ElevenLabs: the client secret is minted for 300 s.
  "elevenlabs-live": 240_000,
  "grok-live": 240_000,
};

// A new chat or a new sign-in must never inherit the previous caller's credential.
let cache = new WeakMap<LiveLine, CachedGrant>();

// The grant bakes the history into the persona, so only the exact same history may reuse it:
// a shape summary collides across chats once their replies hit the history caps.
function historyKey(history: LiveHistoryMessage[]): string {
  return JSON.stringify(history);
}

/** One mint, no cache. Throws with the server's error (no key, vendor refusal). */
function mintLiveGrant(
  engine: LiveEngineMode,
  line: LiveLine,
  body: LiveGrantBody,
): Promise<LiveGrant> {
  return line.grant(engine, body);
}

/** Mint now so the next call on `engine` starts without waiting. Idempotent while a fresh grant waits. */
export function prewarmLiveGrant(
  engine: LiveEngineMode,
  line: LiveLine,
  history: LiveHistoryMessage[],
): void {
  const ttl = GRANT_TTL_MS[engine];

  if (!ttl) {
    return;
  }

  const cached = cache.get(line);
  const wanted = historyKey(history);

  if (
    cached?.engine === engine &&
    cached.historyKey === wanted &&
    Date.now() - cached.mintedAt < ttl
  ) {
    return;
  }

  const promise = mintLiveGrant(engine, line, history.length ? { history } : {});
  // A failed prewarm is not an error the user sees: the call mints again and reports that one.
  promise.catch(() => cache.get(line)?.promise === promise && cache.delete(line));
  cache.set(line, { engine, historyKey: wanted, mintedAt: Date.now(), promise });
}

/** The prewarmed grant when it is fresh and was minted for this history, else a new mint. */
export async function takeLiveGrant(
  engine: LiveEngineMode,
  line: LiveLine,
  history: LiveHistoryMessage[],
): Promise<LiveGrant> {
  const cached = cache.get(line);
  cache.delete(line);
  const ttl = GRANT_TTL_MS[engine] ?? 0;

  if (
    cached?.engine === engine &&
    cached.historyKey === historyKey(history) &&
    Date.now() - cached.mintedAt < ttl
  ) {
    try {
      return await cached.promise;
    } catch {
      // Fall through to a fresh mint.
    }
  }

  return mintLiveGrant(engine, line, history.length ? { history } : {});
}

/** Drop every prewarmed grant (a config change invalidates their persona/voice). */
export function clearLiveGrants(): void {
  cache = new WeakMap();
}
