import { profileName } from "../company/identity";
import { accounts, audio, voiceLive, type HermesHub } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { protectedProcedure, superadminProcedure } from "../index";
import {
  chooseCallModeInputSchema,
  chooseVoiceInputSchema,
  hermesLanguage,
  liveGrantInputSchema,
  liveGrantSchema,
  liveReleaseInputSchema,
  liveStatusSchema,
  transcribeInputSchema,
  voiceBotInputSchema,
  voiceStatusSchema,
  warmInputSchema,
} from "../schemas/voice";
import { RECORDING_TYPE } from "../voice-note";

const okSchema = z.object({ ok: z.boolean() });

async function everyBot(hub: HermesHub): Promise<string[]> {
  return (await hub.listBots()).map((bot) => bot.name);
}

export const voiceRouter = {
  /** How a Bot hears and speaks now, and what each voice Novogent offers would need. */
  status: protectedProcedure
    .input(voiceBotInputSchema)
    .output(voiceStatusSchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      return audio.readVoice(hub, profileName(hub, input.botId));
    }),

  /**
   * Makes every Bot hear and speak with one voice. A key the person pasted goes to Hermes's own
   * store for each Bot; an OpenAI key is tried first (listing models costs nothing). ElevenLabs
   * has no free check: the hello the sheet plays afterwards is the test.
   */
  choose: superadminProcedure
    .input(chooseVoiceInputSchema)
    .output(okSchema)
    .errors({ KEY_NEEDED: { status: 422 }, KEY_REJECTED: { status: 422 } })
    .handler(async ({ context, input, errors }) => {
      const hub = await context.hermes();
      const bots = await everyBot(hub);
      if (input.choice !== "hermes" && !input.key) {
        const states = await Promise.all(bots.map((bot) => audio.readVoice(hub, bot)));
        const missing = states.some(
          (state) => state.options.find((option) => option.id === input.choice)?.needs === "key",
        );
        if (missing) throw errors.KEY_NEEDED();
      }
      if (input.choice === "openai" && input.key) {
        const works = await audio.checkOpenAiKey(hub, input.key).catch(() => null);
        if (works === false) throw errors.KEY_REJECTED();
      }
      for (const bot of bots) await audio.chooseVoice(hub, bot, input.choice, input.key);
      // Running Bots read keys from their environment; a gateway that is down reads them on start.
      if (input.key) await accounts.reloadKeys(hub);
      return { ok: true };
    }),

  /** Starts the one-time install Hermes's own voice needs to hear, on the server. */
  setUp: superadminProcedure
    .input(voiceBotInputSchema)
    .output(okSchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      await audio.setUpHearing(hub, profileName(hub, input.botId));
      return { ok: true };
    }),

  /** The words in one recording, through the Bot's own speech-to-text. Nothing is kept. */
  transcribe: protectedProcedure
    .input(transcribeInputSchema)
    .output(z.object({ text: z.string() }))
    .errors({ VOICE_NOT_SET_UP: { status: 409 }, RECORDING_TOO_LARGE: { status: 413 } })
    .handler(async ({ context, input, errors }) => {
      if (input.audio.size === 0)
        throw new ORPCError("BAD_REQUEST", { message: "The recording is empty." });
      if (!RECORDING_TYPE.test(input.audio.type))
        throw new ORPCError("BAD_REQUEST", { message: "Not a recording." });
      const bytes = new Uint8Array(await input.audio.arrayBuffer());
      try {
        const hub = await context.hermes(input.botId);
        const text = await audio.transcribe(
          hub,
          profileName(hub, input.botId),
          bytes,
          input.audio.type,
          hermesLanguage(input.language),
        );
        return { text };
      } catch (error) {
        if (error instanceof audio.VoiceNotSetUp) throw errors.VOICE_NOT_SET_UP();
        if (error instanceof audio.RecordingTooLarge) throw errors.RECORDING_TOO_LARGE();
        throw error;
      }
    }),

  /** Holds the Bot's speech engines warm through a call, or lets go of them when it ends. */
  warm: protectedProcedure
    .input(warmInputSchema)
    .output(okSchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      await audio.warm(hub, profileName(hub, input.botId), input.lease, input.active);
      return { ok: true };
    }),

  /** A call on a vendor's live voice model, with the keys Hermes keeps for the Bot. */
  live: {
    /** How the Bot's calls talk, and which live engine its keys can start. */
    status: protectedProcedure
      .input(voiceBotInputSchema)
      .output(liveStatusSchema)
      .handler(async ({ context, input }) => {
        const hub = await context.hermes(input.botId);
        return voiceLive.status(hub, profileName(hub, input.botId));
      }),

    /** Sets how every Bot's calls talk, as the voice choice applies to every Bot. */
    choose: superadminProcedure
      .input(chooseCallModeInputSchema)
      .output(okSchema)
      .handler(async ({ context, input }) => {
        const hub = await context.hermes();
        for (const bot of await everyBot(hub)) await voiceLive.choose(hub, bot, input.mode);
        return { ok: true };
      }),

    /**
     * Opens one call's session on a live engine. The answer carries a short-lived vendor token for
     * this call only; nothing here logs it.
     */
    grant: protectedProcedure
      .input(liveGrantInputSchema)
      .output(liveGrantSchema)
      .errors({ LIVE_NOT_SET_UP: { status: 409 }, LIVE_KEY_REFUSED: { status: 422 } })
      .handler(async ({ context, input, errors }) => {
        const { botId, engine, ...body } = input;
        try {
          const hub = await context.hermes(botId);
          return await voiceLive.grant(hub, profileName(hub, botId), engine, body, liveGrantSchema);
        } catch (error) {
          if (error instanceof voiceLive.LiveNotSetUp) throw errors.LIVE_NOT_SET_UP();
          if (error instanceof voiceLive.LiveKeyRefused) throw errors.LIVE_KEY_REFUSED();
          throw error;
        }
      }),

    /** The call hung up: ends the vendor session Hermes opened for it, when there is one. */
    release: protectedProcedure
      .input(liveReleaseInputSchema)
      .output(okSchema)
      .handler(async ({ context, input }) => {
        const hub = await context.hermes(input.botId);
        await voiceLive.release(hub, profileName(hub, input.botId), input.engine, input.releaseId);
        return { ok: true };
      }),
  },
};
