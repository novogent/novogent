import { z } from "zod";

import { speechLanguageSchema, type SpeechLanguage } from "./appearance.ts";
import { botIdSchema } from "./bots.ts";
import { ownKey, secret } from "./secret.ts";

// How Bots hear and speak: Hermes's own speech settings per Bot, the voices Novogent offers to pick
// from, the audio of one turn, and the voice socket a call hears and speaks through. Hermes's
// provider names stay on the server; a client sees Novogent's choices and the services' own names
// for the details line.

/** Hermes takes recordings up to this size; a longer one is refused before it is sent. */
export const MAX_RECORDING_BYTES = 25 * 1024 * 1024;

/** The voices a person can pick: Hermes's own free voices, or a service's API with their key. */
export const VOICE_CHOICES = ["hermes", "openai", "elevenlabs"] as const;
export const voiceChoiceSchema = z.enum(VOICE_CHOICES);
export type VoiceChoice = z.infer<typeof voiceChoiceSchema>;

export const voiceOptionSchema = z.object({
  id: voiceChoiceSchema,
  /** It can hear and speak for this Bot now. */
  ready: z.boolean(),
  /** What it still needs: the person's key, or a one-time setup on the server. */
  needs: z.enum(["key", "setup"]).nullable(),
});
export type VoiceOption = z.infer<typeof voiceOptionSchema>;

export const voiceStatusSchema = z.object({
  /** The voice the Bot uses now; `other` is one set up in Hermes itself. */
  inUse: z.enum([...VOICE_CHOICES, "other"]),
  /** It can turn the person's speech into text. */
  hears: z.boolean(),
  /** It can say its replies out loud. */
  speaks: z.boolean(),
  /** The services that hear and speak, by their own names, for a details line. */
  hearing: z.string().nullable(),
  speaking: z.string().nullable(),
  options: z.array(voiceOptionSchema),
  /** The server is installing what Hermes's own voice needs to hear. */
  settingUp: z.boolean(),
});
export type VoiceStatus = z.infer<typeof voiceStatusSchema>;

export const voiceBotInputSchema = z.object({ botId: botIdSchema });

/** An API key the person pasted: printable characters only, never logged or returned. */
const voiceKeySchema = z
  .string()
  .trim()
  .min(8)
  .max(512)
  .regex(/^[\x21-\x7e]+$/, "A key has no spaces");

const voiceSelection = voiceBotInputSchema.extend({ everyBot: z.boolean().default(false) });

export const chooseVoiceInputSchema = voiceSelection.extend({
  choice: voiceChoiceSchema,
  key: ownKey(secret(voiceKeySchema)).optional(),
});

export const SPEECH_WORDS_MAX = 100;
const spokenWord = z.string().trim().min(1).max(60);
/** A name or a term the person says often, and what speech-to-text writes for it when they know it. */
export const speechWordSchema = z.object({ word: spokenWord, heardAs: spokenWord.nullable() });
export type SpeechWord = z.infer<typeof speechWordSchema>;
export const speechWordsSchema = z.array(speechWordSchema).max(SPEECH_WORDS_MAX);

export const transcribeInputSchema = z.object({
  botId: botIdSchema,
  audio: z.file().max(MAX_RECORDING_BYTES),
  /** The language to hear it in; the client sends it, since a call can change it between turns. */
  language: speechLanguageSchema,
});

/** Hermes's form of a language to hear in: a code, or null to detect it. */
export const hermesLanguage = (language: SpeechLanguage): string | null =>
  language === "auto" ? null : language;

const turnIdSchema = z.number().int().nonnegative();

/**
 * What a page sends on a Bot's voice socket (`/voice/<botId>` on the server): a turn to hear live
 * (`listen`, its 16-bit mono PCM as binary frames, then `done` or `drop`) and sentences to say in
 * the Bot's voice, in order (`say`; `hush` stops them all).
 */
export const voiceSocketInSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("listen"),
    turn: turnIdSchema,
    rate: z.number().int().min(8000).max(48_000),
    language: speechLanguageSchema,
  }),
  z.object({ type: z.literal("done"), turn: turnIdSchema }),
  z.object({ type: z.literal("drop"), turn: turnIdSchema }),
  z.object({
    type: z.literal("say"),
    id: turnIdSchema,
    /** One sentence or a few; a reply is said a sentence at a time. */
    text: z.string().trim().min(1).max(2000),
  }),
  z.object({ type: z.literal("hush") }),
]);
export type VoiceSocketIn = z.infer<typeof voiceSocketInSchema>;

/**
 * What the server answers. A turn: the words so far, then its words or `unheard` (no live hearing:
 * send the recording). A sentence, strictly in the order asked: `start` and its 16-bit mono PCM
 * as binary frames, or `clip` and one binary frame of encoded audio; then `said`, or `unsaid`.
 */
export const voiceSocketOutSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("partial"), turn: turnIdSchema, text: z.string() }),
  z.object({ type: z.literal("heard"), turn: turnIdSchema, text: z.string() }),
  z.object({ type: z.literal("unheard"), turn: turnIdSchema }),
  z.object({ type: z.literal("start"), id: turnIdSchema, rate: z.number().int().positive() }),
  z.object({ type: z.literal("clip"), id: turnIdSchema, mime: z.string().regex(/^audio\//) }),
  z.object({ type: z.literal("said"), id: turnIdSchema }),
  z.object({ type: z.literal("unsaid"), id: turnIdSchema, notSetUp: z.boolean() }),
]);
export type VoiceSocketOut = z.infer<typeof voiceSocketOutSchema>;

/** Why the server closed a voice socket; any other close is a dropped line. */
export const VOICE_CLOSE = { signedOut: 4401 } as const;

export const warmInputSchema = z.object({
  botId: botIdSchema,
  /** Names the call holding the engines warm, so ending it lets go of its hold only. */
  lease: z.string().regex(/^novogent-[a-z]+-[a-z0-9]{4,16}$/),
  active: z.boolean(),
});

// ── Live voice ───────────────────────────────────────────────────────────────
// A call can run on a vendor's live speech-to-speech model that holds the conversation while the
// Bot does the work. Hermes keeps every vendor key and opens one short-lived session per call; the
// device opens the vendor's line with it.

export const LIVE_ENGINES = ["gpt-live", "grok-live", "gemini-live", "elevenlabs-live"] as const;
export const liveEngineSchema = z.enum(LIVE_ENGINES);
export type LiveEngine = z.infer<typeof liveEngineSchema>;

/** How calls talk: `chained` turn by turn, `auto` a ready live engine (else chained), or one engine. */
export const CALL_MODES = ["auto", "chained", ...LIVE_ENGINES] as const;
export const callModeSchema = z.enum(CALL_MODES);
export type CallMode = z.infer<typeof callModeSchema>;

export const liveStatusSchema = z.object({
  /** What the Bot is set to. */
  selected: callModeSchema,
  /** What its next call uses: `auto` resolved, or `chained`. */
  mode: z.enum(["chained", ...LIVE_ENGINES]),
  engines: z.array(
    z.object({
      engine: liveEngineSchema,
      available: z.boolean(),
      /** Why it cannot start, in Hermes's words. */
      reason: z.string().nullable(),
      model: z.string(),
      voice: z.string(),
    }),
  ),
});
export type LiveStatus = z.infer<typeof liveStatusSchema>;

const liveHistoryMessageSchema = z.object({
  type: z.literal("message"),
  role: z.enum(["assistant", "developer", "user"]),
  content: z
    .array(z.object({ type: z.enum(["input_text", "output_text"]), text: z.string().max(8000) }))
    .max(16),
});

/** What opens a call's session, in Hermes's words; the engine reads the fields it uses. */
export const liveGrantBodySchema = z.object({
  /** GPT-Live: the device's WebRTC offer, byte for byte. */
  sdp: z.string().min(1).max(100_000).optional(),
  /** Earlier text turns the voice should know. */
  history: z.array(liveHistoryMessageSchema).max(40).optional(),
  /** Gemini Live's reconnect: the model and voice, its resume handle, search off after a quota. */
  model: z.string().max(200).optional(),
  voice: z.string().max(200).optional(),
  resume_handle: z.string().max(4000).optional(),
  no_search: z.boolean().optional(),
});
export type LiveGrantBody = z.infer<typeof liveGrantBodySchema>;

export const liveGrantInputSchema = liveGrantBodySchema.extend({
  botId: botIdSchema,
  engine: liveEngineSchema,
});

/**
 * One call's session: a WebRTC answer (GPT-Live), or a short-lived token with the vendor's address
 * and the setup Hermes built (the WebSocket engines). The token opens one call only.
 */
export const liveGrantSchema = z.object({
  engine: liveEngineSchema,
  /** A line the voice says once the call connects, when the Bot has one. */
  greeting: z.string().nullish(),
  token: z.string().optional(),
  url: z.string().url().optional(),
  ws_url: z.string().url().optional(),
  model: z.string().nullish(),
  voice: z.string().nullish(),
  expires_at: z.union([z.string(), z.number()]).nullish(),
  resumed: z.boolean().nullish(),
  session_update: z.record(z.string(), z.unknown()).optional(),
  session: z.object({ id: z.string().nullish() }).nullish(),
  transport: z.object({ type: z.string(), sdp: z.string() }).nullish(),
  protocol: z.string().nullish(),
  release_id: z.string().nullish(),
  auth_fallback: z
    .object({ reason: z.string().nullish(), from: z.string().nullish(), to: z.string().nullish() })
    .nullish(),
});
export type LiveGrant = z.infer<typeof liveGrantSchema>;

export const liveReleaseInputSchema = z.object({
  botId: botIdSchema,
  engine: liveEngineSchema,
  releaseId: z.string().min(1).max(500),
});

export const chooseCallModeInputSchema = voiceSelection.extend({ mode: callModeSchema });
