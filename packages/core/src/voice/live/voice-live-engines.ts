// Third-party code under the MIT license, changed for Novogent: see THIRD_PARTY_NOTICES.md, "Live voice engines".

import { GeminiLiveSession } from "./gemini-live.ts";
import type { LiveLine } from "./line.ts";
import { RealtimeSocketLiveSession } from "./realtime-socket-live.ts";
import {
  type LiveEngineMode,
  type LiveHistoryMessage,
  type VoiceLiveHandlers,
  VoiceLiveSession,
  type VoiceLiveTransport,
} from "./voice-live.ts";
import { prewarmLiveGrant } from "./voice-live-grant.ts";

/**
 * The live voice engines a call can run on, by the Bot's `voice.voice_chat_mode`. One row per
 * vendor; every row implements `VoiceLiveTransport`, so the call drives each engine the same way.
 * Mirrors Hermes's `speech/voice/live_engines.py::LIVE_ENGINES`.
 */

interface LiveEngine {
  create: (handlers: VoiceLiveHandlers, line: LiveLine) => VoiceLiveTransport;
  /** Mint the session grant ahead of the call; absent when the session cannot be made early. */
  prewarm?: (line: LiveLine, history: LiveHistoryMessage[]) => void;
}

export const LIVE_ENGINES: Record<LiveEngineMode, LiveEngine> = {
  "elevenlabs-live": {
    create: (handlers, line) => new RealtimeSocketLiveSession("elevenlabs-live", handlers, line),
    prewarm: (line, history) => prewarmLiveGrant("elevenlabs-live", line, history),
  },
  "gemini-live": {
    create: (handlers, line) => new GeminiLiveSession(handlers, line),
    prewarm: (line, history) => prewarmLiveGrant("gemini-live", line, history),
  },
  // Its session is created from the call's own WebRTC offer, and creating it starts billing.
  "gpt-live": { create: (handlers, line) => new VoiceLiveSession(handlers, line) },
  "grok-live": {
    create: (handlers, line) => new RealtimeSocketLiveSession("grok-live", handlers, line),
    prewarm: (line, history) => prewarmLiveGrant("grok-live", line, history),
  },
};
