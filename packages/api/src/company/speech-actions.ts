import { randomUUID } from "node:crypto";

import { accounts, audio, voiceLive, type BotConnection, type HermesHub } from "@novogent/hermes";
import { z } from "zod";

import {
  callModeSchema,
  chooseVoiceInputSchema,
  hermesLanguage,
  liveEngineSchema,
  liveGrantBodySchema,
  liveGrantSchema,
  liveReleaseInputSchema,
  liveStatusSchema,
  MAX_RECORDING_BYTES,
  speechWordsSchema,
  transcribeInputSchema,
  voiceOptionSchema,
  voiceStatusSchema,
  warmInputSchema,
  type LiveEngine,
} from "../schemas/voice";
import { RECORDING_TYPE } from "../voice-note";
import { BindingError } from "./bindings";

const owner = z.string().regex(/^[0-9a-f]{64}$/);
const recording = z
  .string()
  .min(4)
  .max(4 * Math.ceil(MAX_RECORDING_BYTES / 3))
  .regex(/^[A-Za-z0-9+/]+={0,2}$/)
  .refine(
    (value) => value.length % 4 === 0 && Buffer.byteLength(value, "base64") <= MAX_RECORDING_BYTES,
  );
export const recordingMime = z.string().max(255).regex(RECORDING_TYPE);

/** The company server chooses recipients. Each command runs on one verified profile. */
export const speechAction = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("status") }),
  z.strictObject({ op: z.literal("checkKey"), key: chooseVoiceInputSchema.shape.key.unwrap() }),
  chooseVoiceInputSchema
    .pick({ choice: true, key: true })
    .strict()
    .extend({ op: z.literal("choose") }),
  z.strictObject({ op: z.literal("reload") }),
  z.strictObject({ op: z.literal("setUp") }),
  z.strictObject({
    op: z.literal("transcribe"),
    data: recording,
    mime: recordingMime,
    language: transcribeInputSchema.shape.language,
    words: speechWordsSchema,
  }),
  warmInputSchema
    .omit({ botId: true })
    .strict()
    .extend({ op: z.literal("warm") }),
  z.strictObject({ op: z.literal("liveStatus") }),
  z.strictObject({ op: z.literal("liveChoose"), mode: callModeSchema }),
  z.strictObject({
    op: z.literal("grant"),
    owner,
    engine: liveEngineSchema,
    body: liveGrantBodySchema.strict(),
  }),
  liveReleaseInputSchema
    .omit({ botId: true })
    .strict()
    .extend({ op: z.literal("release"), owner }),
]);
export type SpeechAction = z.infer<typeof speechAction>;

const transcript = z.discriminatedUnion("ok", [
  z.strictObject({ ok: z.literal(true), text: z.string() }),
  z.strictObject({
    ok: z.literal(false),
    reason: z.enum(["VOICE_NOT_SET_UP", "RECORDING_TOO_LARGE"]),
  }),
]);
const grantResult = z.discriminatedUnion("ok", [
  z.strictObject({ ok: z.literal(true), grant: liveGrantSchema.strict() }),
  z.strictObject({ ok: z.literal(false), reason: z.enum(["LIVE_NOT_SET_UP", "LIVE_KEY_REFUSED"]) }),
]);
export const speechResult = z.discriminatedUnion("op", [
  z.strictObject({
    op: z.literal("status"),
    status: voiceStatusSchema.strict().extend({ options: z.array(voiceOptionSchema.strict()) }),
  }),
  z.strictObject({ op: z.literal("checkKey"), valid: z.boolean() }),
  z.strictObject({ op: z.literal("choose") }),
  z.strictObject({ op: z.literal("reload") }),
  z.strictObject({ op: z.literal("setUp") }),
  z.strictObject({ op: z.literal("transcribe"), result: transcript }),
  z.strictObject({ op: z.literal("warm") }),
  z.strictObject({
    op: z.literal("liveStatus"),
    status: liveStatusSchema
      .strict()
      .extend({ engines: z.array(liveStatusSchema.shape.engines.element.strict()) }),
  }),
  z.strictObject({ op: z.literal("liveChoose") }),
  z.strictObject({ op: z.literal("grant"), result: grantResult }),
  z.strictObject({ op: z.literal("release"), ok: z.boolean() }),
]);
export type SpeechResult = z.infer<typeof speechResult>;

interface Call {
  owner: string;
  bot: BotConnection;
  engine: LiveEngine;
  lifetime: AbortSignal | undefined;
  releaseId: string;
  disconnect: () => void;
}

// Hermes keeps the last 64 open Nous calls per home (speech/voice/live.py). Keep no grant tokens.
const calls = new WeakMap<HermesHub, Map<string, Call>>();
const OPEN_LIMIT = 64;

function forget(active: Map<string, Call>, id: string, call: Call) {
  active.delete(id);
  call.lifetime?.removeEventListener("abort", call.disconnect);
}

function hold(hub: HermesHub, call: Omit<Call, "disconnect">): string {
  const active = calls.get(hub) ?? new Map<string, Call>();
  calls.set(hub, active);
  if (active.size >= OPEN_LIMIT) {
    active.values().next().value?.disconnect();
  }
  const id = randomUUID();
  const held: Call = {
    ...call,
    disconnect: () => {
      forget(active, id, held);
      if (hub.isCurrent(held.bot))
        void voiceLive
          .release(hub, held.bot.profile, held.engine, held.releaseId)
          .catch(() => undefined);
    },
  };
  active.set(id, held);
  held.lifetime?.addEventListener("abort", held.disconnect, { once: true });
  return id;
}

async function grant(
  hub: HermesHub,
  profile: string,
  input: Extract<SpeechAction, { op: "grant" }>,
  lifetime?: AbortSignal,
): Promise<SpeechResult> {
  const bot = hub.bot(profile);
  const { engine, owner, body, op } = input;
  const answer = await voiceLive.grant(hub, profile, engine, body, liveGrantSchema);
  if (answer.engine !== engine || !hub.isCurrent(bot)) throw new BindingError("mismatch");
  const releaseId = answer.release_id;
  if (lifetime?.aborted) {
    // The peer disappeared while Hermes was opening a billable call.
    if (releaseId) await voiceLive.release(hub, profile, engine, releaseId).catch(() => undefined);
    throw new BindingError("unreachable");
  }
  if (releaseId) answer.release_id = hold(hub, { bot, engine, owner, lifetime, releaseId });
  return { op, result: { ok: true, grant: answer } };
}

export async function executeSpeech(
  hub: HermesHub,
  profile: string,
  input: SpeechAction,
  lifetime?: AbortSignal,
): Promise<SpeechResult> {
  const { op } = input;
  if (lifetime?.aborted) throw new BindingError("unreachable");
  try {
    switch (op) {
      case "status":
        return { op, status: await audio.readVoice(hub, profile) };
      case "checkKey": {
        const valid = await audio.checkOpenAiKey(hub, input.key);
        if (valid === null) throw new BindingError("unreachable");
        return { op, valid };
      }
      case "choose":
        await audio.chooseVoice(hub, profile, input.choice, input.key);
        return { op };
      case "reload":
        await accounts.reloadKeys(hub);
        return { op };
      case "setUp":
        await audio.setUpHearing(hub, profile);
        return { op };
      case "transcribe": {
        if (Buffer.byteLength(input.data, "base64") > MAX_RECORDING_BYTES)
          return { op, result: { ok: false, reason: "RECORDING_TOO_LARGE" } };
        const bytes = Buffer.from(input.data, "base64");
        if (
          !bytes.length ||
          bytes.toString("base64") !== input.data ||
          !recordingMime.safeParse(input.mime).success
        )
          throw new BindingError("mismatch");
        const text = await audio.transcribe(hub, profile, bytes, input.mime, {
          language: hermesLanguage(input.language),
          words: input.words,
        });
        return { op, result: { ok: true, text } };
      }
      case "warm":
        await audio.warm(hub, profile, input.lease, input.active);
        return { op };
      case "liveStatus":
        return { op, status: await voiceLive.status(hub, profile) };
      case "liveChoose":
        await voiceLive.choose(hub, profile, input.mode);
        return { op };
      case "grant":
        return await grant(hub, profile, input, lifetime);
      case "release": {
        const active = calls.get(hub);
        const held = active?.get(input.releaseId);
        if (
          !active ||
          !held ||
          held.owner !== input.owner ||
          held.engine !== input.engine ||
          held.bot.profile !== profile ||
          !hub.isCurrent(held.bot) ||
          held.lifetime !== lifetime
        )
          return { op, ok: false };
        forget(active, input.releaseId, held);
        await voiceLive.release(hub, profile, held.engine, held.releaseId);
        return { op, ok: true };
      }
    }
  } catch (error) {
    if (op === "transcribe") {
      if (error instanceof audio.VoiceNotSetUp)
        return { op, result: { ok: false, reason: "VOICE_NOT_SET_UP" } };
      if (error instanceof audio.RecordingTooLarge)
        return { op, result: { ok: false, reason: "RECORDING_TOO_LARGE" } };
    }
    if (op === "grant") {
      if (error instanceof voiceLive.LiveNotSetUp)
        return { op, result: { ok: false, reason: "LIVE_NOT_SET_UP" } };
      if (error instanceof voiceLive.LiveKeyRefused)
        return { op, result: { ok: false, reason: "LIVE_KEY_REFUSED" } };
    }
    if (error instanceof BindingError) throw error;
    // Vendor failures can echo a key, a recording or a session token.
    throw new BindingError("unreachable");
  }
}
