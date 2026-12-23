import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { runSpeechAction } from "../company/ability-dispatch";
import { BindingError } from "../company/bindings";
import { companyDirectory, type CompanySource } from "../company/installations";
import { locateProfile } from "../company/profile-dispatch";
import { recordingMime, type SpeechAction } from "../company/speech-actions";
import { keepSpeechWords, speechWordsOf } from "../company/speech-words";
import { digest } from "../files/attachments";
import {
  personProcedure,
  protectedProcedure,
  signedInProcedure,
  superadminProcedure,
} from "../index";
import {
  chooseCallModeInputSchema,
  chooseVoiceInputSchema,
  liveGrantInputSchema,
  liveGrantSchema,
  liveReleaseInputSchema,
  liveStatusSchema,
  MAX_RECORDING_BYTES,
  speechWordsSchema,
  transcribeInputSchema,
  voiceBotInputSchema,
  voiceStatusSchema,
  warmInputSchema,
} from "../schemas/voice";

const okSchema = z.object({ ok: z.boolean() });

const ownerOf = (session: string, botId: string) =>
  digest(Buffer.from(JSON.stringify([session, botId])));

async function recipients(
  context: CompanySource,
  input: { botId: string; everyBot: boolean },
  signal?: AbortSignal,
) {
  const ids = new Set([input.botId]);
  if (input.everyBot) {
    const directory = await companyDirectory(context);
    if (!directory.current || !directory.complete) throw new BindingError("unreachable");
    if (!directory.bots.some((bot) => bot.id === input.botId)) throw new BindingError("changed");
    for (const bot of directory.bots) ids.add(bot.id);
  }
  const targets = new Map<string, string>();
  for (const id of ids) {
    signal?.throwIfAborted();
    const target = await locateProfile(context, id);
    targets.set(id, target.bot.installationId);
  }
  return targets;
}

/** Once writes start, an unreachable home must not turn a partial change into a success. */
async function applyChoice(
  context: CompanySource,
  targets: Map<string, string>,
  action: Extract<SpeechAction, { op: "choose" | "liveChoose" }>,
  signal?: AbortSignal,
) {
  const reload = new Map<string, string>();
  let ok = true;
  for (const [id, home] of targets) {
    if (signal?.aborted) break;
    // Hermes can save the key before a subsequent provider write fails.
    if (action.op === "choose" && action.key) reload.set(home, id);
    const reply = await runSpeechAction(context, id, action, signal).catch(() => null);
    if (reply?.op !== action.op) ok = false;
  }
  for (const id of reload.values()) {
    const reply = await runSpeechAction(context, id, { op: "reload" }).catch(() => null);
    if (reply?.op !== "reload") ok = false;
  }
  signal?.throwIfAborted();
  return { ok };
}

export const voiceRouter = {
  /** How a Bot hears and speaks now, and what each voice Novogent offers would need. */
  status: protectedProcedure
    .input(voiceBotInputSchema)
    .output(voiceStatusSchema)
    .handler(async ({ context, input, signal }) => {
      const reply = await runSpeechAction(context, input.botId, { op: "status" }, signal);
      if (reply.op !== "status") throw new BindingError("mismatch");
      return reply.status;
    }),

  /**
   * Sets one Bot's voice, or every Bot's when requested. A supplied key goes to the chosen
   * profiles only. OpenAI supports a free key check. ElevenLabs is tested by the greeting.
   */
  choose: superadminProcedure
    .input(chooseVoiceInputSchema)
    .output(okSchema)
    .errors({ KEY_NEEDED: { status: 422 }, KEY_REJECTED: { status: 422 } })
    .handler(async ({ context, input, errors, signal }) => {
      const targets = await recipients(context, input, signal);
      const key = input.choice === "hermes" ? undefined : input.key;
      const homes = new Map<string, string>();
      for (const [id, home] of targets) {
        const reply = await runSpeechAction(context, id, { op: "status" }, signal);
        if (reply.op !== "status") throw new BindingError("mismatch");
        const option = reply.status.options.find((row) => row.id === input.choice);
        if (option?.needs === "key" && !key) throw errors.KEY_NEEDED();
        if (!option || (!option.ready && !(option.needs === "key" && key))) return { ok: false };
        homes.set(home, id);
      }
      if (input.choice === "openai" && key) {
        for (const id of homes.values()) {
          const reply = await runSpeechAction(context, id, { op: "checkKey", key }, signal);
          if (reply.op !== "checkKey") throw new BindingError("mismatch");
          if (!reply.valid) throw errors.KEY_REJECTED();
        }
      }
      return applyChoice(context, targets, { op: "choose", choice: input.choice, key }, signal);
    }),

  /** Starts the one-time install Hermes's own voice needs to hear, on the server. */
  setUp: superadminProcedure
    .input(voiceBotInputSchema)
    .output(okSchema)
    .handler(async ({ context, input, signal }) => {
      const reply = await runSpeechAction(context, input.botId, { op: "setUp" }, signal);
      if (reply.op !== "setUp") throw new BindingError("mismatch");
      return { ok: true };
    }),

  /** The names and terms the signed-in person taught speech-to-text, for every Bot. */
  words: personProcedure
    .output(speechWordsSchema)
    .handler(({ context }) => speechWordsOf(context.db, context.person.id)),

  /** Replaces the whole list; answers with it as kept. */
  setWords: personProcedure
    .input(z.object({ words: speechWordsSchema }))
    .output(speechWordsSchema)
    .handler(({ context, input }) => keepSpeechWords(context.db, context.person.id, input.words)),

  /** The words in one recording, through the Bot's own speech-to-text. Nothing is kept. */
  transcribe: protectedProcedure
    .input(transcribeInputSchema)
    .output(z.object({ text: z.string() }))
    .errors({ VOICE_NOT_SET_UP: { status: 409 }, RECORDING_TOO_LARGE: { status: 413 } })
    .handler(async ({ context, input, errors, signal }) => {
      if (input.audio.size === 0)
        throw new ORPCError("BAD_REQUEST", { message: "The recording is empty." });
      if (input.audio.size > MAX_RECORDING_BYTES) throw errors.RECORDING_TOO_LARGE();
      if (!recordingMime.safeParse(input.audio.type).success)
        throw new ORPCError("BAD_REQUEST", { message: "Not a recording." });
      const reply = await runSpeechAction(
        context,
        input.botId,
        {
          op: "transcribe",
          data: Buffer.from(await input.audio.arrayBuffer()).toString("base64"),
          mime: input.audio.type,
          language: input.language,
          words: context.session ? await speechWordsOf(context.db, context.session.user.id) : [],
        },
        signal,
      );
      if (reply.op !== "transcribe") throw new BindingError("mismatch");
      if (!reply.result.ok) throw errors[reply.result.reason]();
      return { text: reply.result.text };
    }),

  /** Holds the Bot's speech engines warm through a call, or lets go of them when it ends. */
  warm: protectedProcedure
    .input(warmInputSchema)
    .output(okSchema)
    .handler(async ({ context, input, signal }) => {
      // Hermes shares lease names across profiles on one machine.
      const scope = [
        input.botId,
        context.actor.kind,
        context.session?.session.id ?? context.actor.id,
        input.lease,
      ];
      const lease = "novogent-warm-" + digest(Buffer.from(JSON.stringify(scope))).slice(0, 16);
      const reply = await runSpeechAction(
        context,
        input.botId,
        { op: "warm", lease, active: input.active },
        signal,
      );
      if (reply.op !== "warm") throw new BindingError("mismatch");
      return { ok: true };
    }),

  /** A call on a vendor's live voice model, with the keys Hermes keeps for the Bot. */
  live: {
    /** How the Bot's calls talk, and which live engine its keys can start. */
    status: protectedProcedure
      .input(voiceBotInputSchema)
      .output(liveStatusSchema)
      .handler(async ({ context, input, signal }) => {
        const reply = await runSpeechAction(context, input.botId, { op: "liveStatus" }, signal);
        if (reply.op !== "liveStatus") throw new BindingError("mismatch");
        return reply.status;
      }),

    /** Sets how the chosen Bot talks on calls, or every Bot when requested. */
    choose: superadminProcedure
      .input(chooseCallModeInputSchema)
      .output(okSchema)
      .handler(async ({ context, input, signal }) => {
        const targets = await recipients(context, input, signal);
        for (const id of targets.keys()) {
          const reply = await runSpeechAction(context, id, { op: "liveStatus" }, signal);
          if (reply.op !== "liveStatus") throw new BindingError("mismatch");
          if (
            input.mode !== "chained" &&
            input.mode !== "auto" &&
            !reply.status.engines.some((row) => row.engine === input.mode && row.available)
          )
            return { ok: false };
        }
        return applyChoice(context, targets, { op: "liveChoose", mode: input.mode }, signal);
      }),

    /**
     * Opens one call's session on a live engine. The answer carries a short-lived vendor token for
     * this call only; nothing here logs it.
     */
    grant: signedInProcedure
      .input(liveGrantInputSchema)
      .output(liveGrantSchema)
      .errors({ LIVE_NOT_SET_UP: { status: 409 }, LIVE_KEY_REFUSED: { status: 422 } })
      .handler(async ({ context, input, errors, signal }) => {
        const { botId, engine, ...body } = input;
        const owner = ownerOf(context.session.session.id, botId);
        signal?.throwIfAborted();
        // Wait for the answer even after hang-up so a late billable session can be closed.
        const reply = await runSpeechAction(context, botId, { op: "grant", owner, engine, body });
        if (reply.op !== "grant") throw new BindingError("mismatch");
        if (!reply.result.ok) throw errors[reply.result.reason]();
        const { grant } = reply.result;
        if (grant.engine !== engine) throw new BindingError("mismatch");
        if (signal?.aborted && grant.release_id)
          await runSpeechAction(context, botId, {
            op: "release",
            owner,
            engine,
            releaseId: grant.release_id,
          }).catch(() => undefined);
        signal?.throwIfAborted();
        return grant;
      }),

    /** The call hung up: ends the vendor session Hermes opened for it, when there is one. */
    release: signedInProcedure
      .input(liveReleaseInputSchema)
      .output(okSchema)
      .handler(async ({ context, input, signal }) => {
        const { botId, engine, releaseId } = input;
        const owner = ownerOf(context.session.session.id, botId);
        const reply = await runSpeechAction(
          context,
          botId,
          { op: "release", owner, engine, releaseId },
          signal,
        );
        if (reply.op !== "release") throw new BindingError("mismatch");
        return { ok: reply.ok };
      }),
  },
};
