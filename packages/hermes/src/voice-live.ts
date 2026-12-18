import { z } from "zod";

import { HermesApiError } from "./api";
import type { HermesHub } from "./hub";

// A Bot's live voice: one vendor speech-to-speech model that holds the conversation while the Bot
// does the work, served by Hermes's own `/api/audio/voice-live/*` routes for the Bot's profile.
// Hermes keeps every vendor key; what leaves here is a short-lived grant for one call that the
// person's device opens the vendor's line with. A grant is never logged.

/** The live engines Hermes serves, by `voice.voice_chat_mode`. */
export const LIVE_ENGINES = ["gpt-live", "grok-live", "gemini-live", "elevenlabs-live"] as const;
export type LiveEngine = (typeof LIVE_ENGINES)[number];

/** How a Bot talks on a call: turn by turn through its own speech engines, or a live engine. */
export const VOICE_CHAT_MODES = ["auto", "chained", ...LIVE_ENGINES] as const;
export type VoiceChatMode = (typeof VOICE_CHAT_MODES)[number];

/** The profile has no credential the live engine can run on. */
export class LiveNotSetUp extends Error {
  override name = "LiveNotSetUp";
}

/** The vendor refused the key the live engine runs on. */
export class LiveKeyRefused extends Error {
  override name = "LiveKeyRefused";
}

const engineStatusSchema = z.object({
  available: z.boolean(),
  reason: z.string().nullish(),
  source: z.string().nullish(),
  model: z.string().nullish(),
  voice: z.string().nullish(),
});

const statusSchema = z.object({
  selected: z.string(),
  mode: z.string(),
  available: z.boolean(),
  reason: z.string().nullish(),
  greeting: z.boolean().nullish(),
  engines: z.record(z.string(), engineStatusSchema),
});

export interface LiveEngineStatus {
  engine: LiveEngine;
  available: boolean;
  /** Why it cannot start, in Hermes's words, when it cannot. */
  reason: string | null;
  model: string;
  voice: string;
}

export interface LiveStatus {
  /** What the Bot's profile says; `auto` stays `auto`. */
  selected: VoiceChatMode;
  /** What the next call uses: `auto` resolved to a ready engine, or `chained`. */
  mode: "chained" | LiveEngine;
  engines: LiveEngineStatus[];
}

const isEngine = (value: string): value is LiveEngine =>
  (LIVE_ENGINES as readonly string[]).includes(value);
const isMode = (value: string): value is VoiceChatMode =>
  (VOICE_CHAT_MODES as readonly string[]).includes(value);

/** How the Bot's next call talks, and which live engine its profile's keys can start. */
export async function status(hub: HermesHub, profile: string): Promise<LiveStatus> {
  const result = await hub.api.request("GET", "/api/audio/voice-live/status", {
    profile,
    schema: statusSchema,
  });
  const mode = isEngine(result.mode) && result.available ? result.mode : "chained";
  return {
    selected: isMode(result.selected) ? result.selected : "chained",
    mode,
    engines: LIVE_ENGINES.map((engine) => {
      const row = result.engines[engine];
      return {
        engine,
        available: row?.available ?? false,
        reason: row?.reason ?? null,
        model: row?.model ?? "",
        voice: row?.voice ?? "",
      };
    }),
  };
}

/** Sets how the Bot's calls talk: `chained`, `auto` (a ready live engine, else chained) or an engine. */
export async function choose(hub: HermesHub, profile: string, mode: VoiceChatMode): Promise<void> {
  await hub.api.request("PUT", "/api/config", {
    profile,
    body: { config: { voice: { voice_chat_mode: mode } } },
    schema: z.object({ ok: z.literal(true) }),
  });
}

/** What Hermes takes to open a call, in its own words. */
export interface LiveGrantBody {
  /** GPT-Live: the device's WebRTC offer, byte for byte. */
  sdp?: string | undefined;
  /** Earlier text turns the voice should know, in the vendor's message shape. */
  history?: unknown[] | undefined;
  /** Gemini Live's reconnect knobs: the model and voice it ran on, the handle its last session
   *  gave, and whether to start without search after a quota refusal. */
  model?: string | undefined;
  voice?: string | undefined;
  resume_handle?: string | undefined;
  no_search?: boolean | undefined;
}

function refusal(error: unknown): Error {
  if (!(error instanceof HermesApiError))
    return error instanceof Error ? error : new Error("Failed");
  if (error.status === 503) return new LiveNotSetUp("Live voice not set up");
  const detail =
    error.detail && typeof error.detail === "object" && "detail" in error.detail
      ? error.detail.detail
      : null;
  if (
    error.status === 502 &&
    detail &&
    typeof detail === "object" &&
    "kind" in detail &&
    detail.kind === "api_key_rejected"
  )
    return new LiveKeyRefused("Live voice key refused");
  return error;
}

/**
 * Opens one call on a live engine with the Bot's profile's credentials. `schema` reads Hermes's
 * answer: the API's `liveGrantSchema` owns that shape, because it hands the answer on to the device.
 */
export async function grant<T>(
  hub: HermesHub,
  profile: string,
  engine: LiveEngine,
  body: LiveGrantBody,
  schema: z.ZodType<T>,
): Promise<T> {
  try {
    return await hub.api.request("POST", "/api/audio/voice-live/session", {
      profile,
      body: { ...body, engine },
      schema,
      // Above Hermes's own budget for starting a call (40 s).
      timeoutMs: 45_000,
    });
  } catch (error) {
    throw refusal(error);
  }
}

/** The call hung up: ends the session Hermes opened for it on the vendor, when there is one. */
export async function release(
  hub: HermesHub,
  profile: string,
  engine: LiveEngine,
  releaseId: string,
): Promise<void> {
  await hub.api.request("POST", "/api/audio/voice-live/release", {
    profile,
    body: { engine, release_id: releaseId },
    schema: z.unknown(),
    timeoutMs: 15_000,
  });
}
