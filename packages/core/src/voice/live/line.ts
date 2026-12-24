import type { LiveGrant, LiveGrantBody } from "@novogent/api/schemas/voice";

import type { VoicePlatform } from "../platform.ts";
import type { LiveEngineMode } from "./voice-live.ts";

/**
 * One Bot's line to the Novogent server for a live call: the server asks Hermes, which holds the
 * vendor keys, to open the vendor session, and to end the one it opened when the call hangs up.
 */
export interface LiveLine {
  /** The microphone, the speaker and the connection a call runs on. */
  readonly platform: VoicePlatform;
  /** The Bot the call is with; grants kept for one Bot are never used for another. */
  readonly botId: string;
  /** Opens a session on `engine`; rejects with the server's error (no key, the vendor refused). */
  grant: (engine: LiveEngineMode, body: LiveGrantBody) => Promise<LiveGrant>;
  /** Ends the vendor session the server opened for the call, once, best effort. */
  release: (engine: LiveEngineMode, releaseId: string) => Promise<void>;
}
