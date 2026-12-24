import { z } from "zod";

import { everyBot } from "./accounts";
import { HermesApiError } from "./api";
import type { HermesHub } from "./hub";
import { PLUGIN } from "./plugin-links";
import { corrected, speechPrompt, type Hearing } from "./speech-words";

// A Bot's ears and voice: Hermes's own speech-to-text and text-to-speech settings for the Bot's
// profile (the same matrix `hermes tools` shows), and the routes that hear one recording in the
// person's language (Novogent's plugin) or say one sentence (Hermes). Audio passes through here to
// Hermes and back; nothing keeps a copy.

/** Hermes has no speech service it can use for this Bot (none set up, or its key is refused). */
export class VoiceNotSetUp extends Error {
  override name = "VoiceNotSetUp";
}

/** Hermes refused a recording as too large. */
export class RecordingTooLarge extends Error {
  override name = "RecordingTooLarge";
}

const NOT_SET_UP =
  /no (stt|tts|speech)|provider (is )?(not|un)available|not installed|no installed|not configured|disabled|configured to use|no provider|api[ _]?key|unauthori[sz]ed|\b40[13]\b/i;

function refusal(error: unknown): Error {
  if (!(error instanceof HermesApiError))
    return error instanceof Error ? error : new Error("Failed");
  if (error.status === 413) return new RecordingTooLarge("Recording too large");
  const detail =
    error.detail && typeof error.detail === "object" && "detail" in error.detail
      ? String(error.detail.detail)
      : "";
  if (error.status === 400 && NOT_SET_UP.test(detail)) return new VoiceNotSetUp("Voice not set up");
  return error;
}

const transcriptSchema = z.object({
  transcript: z.string().nullish(),
});

/**
 * The words in one recording, through the Bot's own speech-to-text, heard in the person's language
 * and with the words they taught it. Hermes's own route hears one language per Bot, so this goes
 * through Novogent's plugin. Silence is an empty string.
 */
export async function transcribe(
  hub: HermesHub,
  profile: string,
  audio: Uint8Array,
  mime: string,
  { language, words }: Hearing,
): Promise<string> {
  const type = mime.split(";")[0]?.trim().toLowerCase() || "audio/webm";
  try {
    const result = await hub.api.request("POST", `/api/plugins/${PLUGIN}/audio/transcribe`, {
      body: {
        profile,
        data_url: `data:${type};base64,${Buffer.from(audio).toString("base64")}`,
        mime_type: type,
        language,
        prompt: speechPrompt(words),
      },
      schema: transcriptSchema,
      // A local model's first transcription loads the model first.
      timeoutMs: 120_000,
    });
    return corrected(result.transcript?.trim() ?? "", words);
  } catch (error) {
    throw refusal(error);
  }
}

const speechSchema = z.object({
  data_url: z.string(),
  mime_type: z.string().nullish(),
});
const DATA_URL = /^data:([^;,]+)?(?:;[^,]*)?;base64,([\s\S]*)$/;

/** One piece of a reply said in the Bot's voice, as audio bytes and their type. */
export async function speak(
  hub: HermesHub,
  profile: string,
  text: string,
): Promise<{ bytes: Uint8Array<ArrayBuffer>; mime: string }> {
  let result: z.infer<typeof speechSchema>;
  try {
    result = await hub.api.request("POST", "/api/audio/speak", {
      profile,
      body: { text },
      schema: speechSchema,
      timeoutMs: 60_000,
    });
  } catch (error) {
    throw refusal(error);
  }
  const parsed = DATA_URL.exec(result.data_url);
  if (!parsed) throw new Error("Hermes answered speech that is not audio");
  const mime = result.mime_type ?? parsed[1] ?? "audio/mpeg";
  if (!mime.startsWith("audio/")) throw new Error("Hermes answered speech that is not audio");
  return { bytes: new Uint8Array(Buffer.from(parsed[2] ?? "", "base64")), mime };
}

/**
 * Holds the Bot's speech engines warm for a call (or lets go of them), so the first turn does not
 * wait on a local model loading. Hermes reports a failed warm-up in the answer, never as a refusal.
 */
export async function warm(
  hub: HermesHub,
  profile: string,
  lease: string,
  active: boolean,
): Promise<void> {
  await Promise.all(
    (["stt", "tts"] as const).map((kind) =>
      hub.api.request("POST", `/api/audio/${kind}-lease`, {
        profile,
        body: { lease, active },
        schema: z.unknown(),
        timeoutMs: 120_000,
      }),
    ),
  );
}

// ── Every language a company speaks ────────────────────────────────────────

/** The Edge voice Hermes ships, which reads every language with English sounds. */
const EDGE_ENGLISH_ONLY = "en-US-AriaNeural";
/** Microsoft's Edge voice that says each sentence in its own language, Turkish among them. */
export const EDGE_MULTILINGUAL = "en-US-AvaMultilingualNeural";

const languageSettingsSchema = z.object({
  stt: z.object({ language: z.string().nullish() }).nullish(),
  tts: z.object({ edge: z.object({ voice: z.string().nullish() }).nullish() }).nullish(),
});

/**
 * Lets one Bot hear and speak every language its people speak: no speech-to-text language of its
 * own (Hermes ships English; each recording names the person's language, or none to detect it)
 * and a multilingual Edge voice in place of Hermes's English-only one. An Edge voice chosen in
 * Hermes itself stays. Bots made later copy both from the main Bot.
 */
export async function keepManyLanguages(hub: HermesHub, profile: string): Promise<void> {
  const config = await hub.api.request("GET", "/api/config", {
    profile,
    schema: languageSettingsSchema,
  });
  const edge = config.tts?.edge?.voice?.trim();
  const change = {
    ...(config.stt?.language ? { stt: { language: "" } } : {}),
    ...(!edge || edge === EDGE_ENGLISH_ONLY ? { tts: { edge: { voice: EDGE_MULTILINGUAL } } } : {}),
  };
  if (Object.keys(change).length === 0) return;
  await hub.api.request("PUT", "/api/config", {
    profile,
    body: { config: change },
    schema: z.object({ ok: z.literal(true) }),
  });
}

/** `keepManyLanguages` on the main Bot first, then every other Bot. Returns the Bots it did not reach. */
export async function keepManyLanguagesEverywhere(hub: HermesHub): Promise<string[]> {
  const failed: string[] = [];
  for (const profile of await everyBot(hub)) {
    await keepManyLanguages(hub, profile).catch(() => failed.push(profile));
  }
  return failed;
}

// ── Which voice a Bot uses ─────────────────────────────────────────────────

/**
 * Novogent's choices as Hermes names each side of them. `hermes` is Hermes's own free pair: local
 * Whisper hears and Microsoft's Edge voice speaks. The keys are the ones both sides read.
 */
const VOICES = {
  hermes: { hearing: "Local Whisper", speaking: "Microsoft Edge TTS", key: null },
  openai: { hearing: "OpenAI", speaking: "OpenAI TTS", key: "VOICE_TOOLS_OPENAI_KEY" },
  elevenlabs: { hearing: "ElevenLabs Scribe", speaking: "ElevenLabs", key: "ELEVENLABS_API_KEY" },
} as const;
export type Voice = keyof typeof VOICES;
const VOICE_IDS = Object.keys(VOICES) as Voice[];
/** OpenAI's speech also runs on the key the Bot's models use. */
const OPENAI_MODELS_KEY = "OPENAI_API_KEY";

const providerSchema = z.object({
  name: z.string(),
  status: z.string().nullish(),
  is_active: z.boolean().nullish(),
  post_setup: z.string().nullish(),
});
const toolsetConfigSchema = z.object({
  providers: z.array(providerSchema),
  active_provider: z.string().nullish(),
});
type Provider = z.infer<typeof providerSchema>;
const envSchema = z.record(z.string(), z.object({ is_set: z.boolean().nullish() }));
const actionSchema = z.object({ running: z.boolean().nullish() });

export interface VoiceSetup {
  inUse: Voice | "other";
  hears: boolean;
  speaks: boolean;
  /** The services that hear and speak now, by Hermes's names for them. */
  hearing: string | null;
  speaking: string | null;
  options: { id: Voice; ready: boolean; needs: "key" | "setup" | null }[];
  /** Hermes is installing what its own voice needs to hear. */
  settingUp: boolean;
}

// The tools picker lists built-ins. Hermes also resolves named command providers in a
// profile's speech registry. Only their names and whether a command exists can leave the host.
const speechRegistry = z
  .object({
    enabled: z.boolean().nullish(),
    provider: z.string().nullish(),
    providers: z.record(z.string(), z.unknown()).nullish(),
  })
  .nullish();
const commandEntry = z.object({
  type: z.string().nullish(),
  command: z.string().trim().min(1),
});
function configured(
  config: z.infer<typeof speechRegistry>,
  fallback: Provider | undefined,
): Provider | undefined {
  if (config?.enabled === false) return undefined;
  const name = config?.provider?.trim();
  if (!name || !config?.providers || !Object.hasOwn(config.providers, name)) return fallback;
  const entry = commandEntry.safeParse(config.providers[name]);
  if (!entry.success || (entry.data.type && entry.data.type.trim().toLowerCase() !== "command"))
    return fallback;
  return { name, status: "ready" };
}

const POST_SETUP_ACTION = "tools-post-setup";

/** How a Bot hears and speaks now, and what each of Novogent's voices would need. */
export async function readVoice(hub: HermesHub, profile: string): Promise<VoiceSetup> {
  const [stt, tts, env, config, action] = await Promise.all([
    hub.api.request("GET", "/api/tools/toolsets/stt/config", {
      profile,
      schema: toolsetConfigSchema,
    }),
    hub.api.request("GET", "/api/tools/toolsets/tts/config", {
      profile,
      schema: toolsetConfigSchema,
    }),
    hub.api.request("GET", "/api/env", { profile, schema: envSchema }),
    hub.api.request("GET", "/api/config", {
      profile,
      schema: z.object({ stt: speechRegistry, tts: speechRegistry }),
    }),
    hub.api
      .request("GET", `/api/actions/${POST_SETUP_ACTION}/status`, { profile, schema: actionSchema })
      .catch(() => ({ running: false })),
  ]);
  const has = (key: string | null) => key !== null && Boolean(env[key]?.is_set);
  const openaiKey = has(VOICES.openai.key) || has(OPENAI_MODELS_KEY);
  const active = (config: z.infer<typeof toolsetConfigSchema>) =>
    config.providers.find((p) => p.is_active) ??
    config.providers.find((p) => p.name === config.active_provider);
  const ready = (provider: Provider | undefined) =>
    provider?.status === "ready" ||
    (provider?.status === "needs_keys" && provider.name.startsWith("OpenAI") && openaiKey);
  const named = (config: z.infer<typeof toolsetConfigSchema>, name: string) =>
    config.providers.find((p) => p.name === name);
  const hearing = configured(config.stt, active(stt));
  const speaking = configured(config.tts, active(tts));
  const inUse =
    VOICE_IDS.find(
      (id) => VOICES[id].hearing === hearing?.name && VOICES[id].speaking === speaking?.name,
    ) ?? "other";
  const own = named(stt, VOICES.hermes.hearing);
  const ownReady = ready(own) && ready(named(tts, VOICES.hermes.speaking));
  return {
    inUse,
    hears: ready(hearing),
    speaks: ready(speaking),
    hearing: hearing?.name ?? null,
    speaking: speaking?.name ?? null,
    options: [
      {
        id: "hermes",
        ready: ownReady,
        needs: !ownReady && own?.status === "needs_setup" && own.post_setup ? "setup" : null,
      },
      { id: "openai", ready: openaiKey, needs: openaiKey ? null : "key" },
      {
        id: "elevenlabs",
        ready: has(VOICES.elevenlabs.key),
        needs: has(VOICES.elevenlabs.key) ? null : "key",
      },
    ],
    settingUp: action.running === true,
  };
}

/**
 * Asks OpenAI, through Hermes, whether a key works, before it replaces one: true or false, or null
 * when Hermes could not check. It lists models, which costs nothing.
 */
export async function checkOpenAiKey(hub: HermesHub, key: string): Promise<boolean | null> {
  const result = await hub.api.request("POST", "/api/providers/validate", {
    body: { key: OPENAI_MODELS_KEY, value: key },
    schema: z.object({ ok: z.boolean(), reachable: z.boolean() }),
  });
  return result.ok ? true : result.reachable ? false : null;
}

/**
 * Makes one Bot hear and speak with `voice`. A key goes to Hermes's own store for that Bot, through
 * the speech settings, which refuse any variable that is not a speech key. The value is never logged.
 */
export async function chooseVoice(
  hub: HermesHub,
  profile: string,
  voice: Voice,
  key?: string,
): Promise<void> {
  const chosen = VOICES[voice];
  if (key && chosen.key) {
    await hub.api.request("PUT", "/api/tools/toolsets/tts/env", {
      profile,
      body: { env: { [chosen.key]: key } },
      schema: z.unknown(),
    });
  }
  await hub.api.request("PUT", "/api/tools/toolsets/stt/provider", {
    profile,
    body: { provider: chosen.hearing },
    schema: z.unknown(),
  });
  await hub.api.request("PUT", "/api/tools/toolsets/tts/provider", {
    profile,
    body: { provider: chosen.speaking },
    schema: z.unknown(),
  });
}

/**
 * Starts the one-time install Hermes's own voice needs to hear (a local Whisper), as Hermes's own
 * background action. Resolves once it started; `readVoice` reports it running.
 */
export async function setUpHearing(hub: HermesHub, profile: string): Promise<void> {
  const stt = await hub.api.request("GET", "/api/tools/toolsets/stt/config", {
    profile,
    schema: toolsetConfigSchema,
  });
  const step = stt.providers.find((p) => p.name === VOICES.hermes.hearing)?.post_setup;
  if (!step) throw new Error("Nothing to set up");
  await hub.api.request("POST", "/api/tools/toolsets/stt/post-setup", {
    profile,
    body: { key: step },
    schema: z.unknown(),
  });
}
