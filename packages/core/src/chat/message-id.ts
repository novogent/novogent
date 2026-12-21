import type { PendingMessage } from "../chat.ts";
import type { SendOptions, StagedFile } from "../react/use-bot-chat.ts";

/** Separate tabs can start a send in the same millisecond. */
export const messageId = () =>
  `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12).padEnd(10, "0")}`;

export interface OutgoingMessage extends SendOptions {
  text: string;
  files: StagedFile[];
}

/** Only the original failed send can reuse its ID. A message dropped from the queue was accepted. */
export function retryMessage(
  message: PendingMessage,
  original: OutgoingMessage | undefined,
): (OutgoingMessage & { id: string }) | null {
  if (message.state !== "failed") return null;
  return original
    ? { ...original, id: message.id }
    : { id: messageId(), text: message.text, files: [] };
}
