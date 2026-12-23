import { audio, BotConnection, type HermesHub } from "@novogent/hermes";
import { z } from "zod";

import { MAX_UPLOAD_BYTES, transfer, transferCommand, Transfers } from "../files/attachments";
import { speechLanguageSchema } from "../schemas/appearance";
import { topicIdSchema } from "../schemas/topics";
import { hermesLanguage, speechWordsSchema } from "../schemas/voice";
import { RECORDING_TYPE, voiceNoteName, voiceNoteText } from "../voice-note";
import { chatAuthor, sentSchema } from "./chat-input";
import { executeMessage } from "./message-actions";
import { BindingError } from "./bindings";

const header = z.strictObject({
  op: z.literal("open"),
  hash: z.string().regex(/^[0-9a-f]{64}$/),
  size: z.int().positive().max(MAX_UPLOAD_BYTES),
  mime: z.string().max(255).regex(RECORDING_TYPE),
  language: speechLanguageSchema,
  words: speechWordsSchema,
});
export const voiceAction = z.strictObject({
  op: z.literal("recording"),
  author: chatAuthor,
  topic: topicIdSchema.nullable(),
  part: transferCommand(header),
});
export const voiceResult = transfer.extend({
  op: z.literal("recording"),
  offset: z.int().nonnegative(),
  upload: z
    .union([
      sentSchema.extend({ words: z.string() }),
      z.enum(["VOICE_NOT_SET_UP", "RECORDING_TOO_LARGE", "NOTHING_HEARD"]),
    ])
    .nullable(),
});
const transfers = new WeakMap<HermesHub, Transfers<z.infer<typeof header>>>();

export async function executeVoice(
  hub: HermesHub,
  profile: string,
  action: z.infer<typeof voiceAction>,
  operation: string,
  source: string,
): Promise<z.infer<typeof voiceResult>> {
  const { op, topic, author, part } = action;
  let store = transfers.get(hub);
  if (!store) {
    store = new Transfers();
    transfers.set(hub, store);
  }
  const receipt = await store.receive(
    JSON.stringify([source, profile, topic, author.id]),
    part,
    async (bytes, info) => {
      let words: string;
      try {
        words = await audio.transcribe(hub, profile, bytes, info.mime, {
          language: hermesLanguage(info.language),
          words: info.words,
        });
      } catch (error) {
        if (error instanceof audio.VoiceNotSetUp) return "VOICE_NOT_SET_UP" as const;
        if (error instanceof audio.RecordingTooLarge) return "RECORDING_TOO_LARGE" as const;
        throw error;
      }
      if (!words) return "NOTHING_HEARD" as const;
      const type = info.mime.split(";")[0]?.trim().toLowerCase() || "audio/webm";
      const staged = await hub.bot(profile).attachFile(bytes, voiceNoteName(type), type, topic);
      const result = await executeMessage(
        hub,
        profile,
        {
          op: "send",
          // Heard words, so no mark or file reference in them works.
          body: voiceNoteText(BotConnection.words.quoted(words), staged.path),
          input: { text: words, topic, how: "queue", author },
        },
        operation,
      );
      if (result.op !== "send") throw new BindingError("mismatch");
      return { ...result.sent, words };
    },
  );
  return { op, ...receipt };
}
