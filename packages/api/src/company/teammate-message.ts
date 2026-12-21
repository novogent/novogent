import { createHash } from "node:crypto";

// How a teammate's message reaches a Bot Chat: Novogent's `ask_teammate` signs it
// `Message from <Name> (@<profile or company Bot ID>): `, Hermes's `message_agent` puts a glyph before the name.
const TEAMMATE_SIGNATURE =
  /^Message from (?:(?!\): )[^\n])+? \(@(b~[a-f0-9]{32}|[a-z0-9][a-z0-9_-]{0,63})\): /;
const NO_REPLY_NEEDED = /^\[no reply needed\]\s*/;

/** A teammate's message in a Bot Chat: the Bot that wrote it and its words; null for any other text. */
export function teammateMessage(text: string): { bot: string; text: string } | null {
  const signed = TEAMMATE_SIGNATURE.exec(text);
  const handle = signed?.[1];
  if (!signed || !handle) return null;
  const words = text.slice(signed[0].length).replace(NO_REPLY_NEEDED, "").trim();
  if (!words) return null;
  // Hermes signs the main profile `@hermes`, a name no Novogent Bot can take.
  return { bot: handle === "hermes" ? "default" : handle, text: words };
}

/** Bind the original envelope (including its unique delivery ID) to its intended reader. */
export function relayDigest(sender: string, recipient: string, message: string) {
  return createHash("sha256")
    .update(JSON.stringify([sender, recipient, message]))
    .digest("hex");
}
