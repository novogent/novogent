import { useCallback, useEffect, useRef } from "react";

import type { ChatState } from "../chat.ts";
import type { TimelineEntry } from "../chat/timeline.ts";
import type { VoicePlatform } from "./platform.ts";
import { dropReady, readyToRead } from "./reading.ts";

/**
 * The reply that answers a message sent from this device at `since`, once it is finished: "wait"
 * until then, null when it was stopped, failed or said nothing, or the message never went out.
 */
export function replyToRead(
  { ended, turn, pending }: Pick<ChatState, "ended" | "turn" | "pending">,
  entries: readonly TimelineEntry[],
  since: number,
): "wait" | { id: string; text: string } | null {
  // No reply comes for it, and the next one to finish may be a routine's.
  const own = pending.findLast(({ author }) => !author);
  if (own?.state === "failed" && own.at >= since) return null;
  if (turn || !ended || ended.at <= since) return "wait";
  // A turn that ended before this device's message got its own is not the answer to it.
  const behind = pending.some(
    ({ author, state }) => !author && (state === "sending" || state === "queued"),
  );
  if (behind) return "wait";
  if (ended.status !== "complete") return null;
  const reply = entries.findLast((entry) => entry.kind === "turn");
  if (reply?.kind !== "turn" || reply.live) return null;
  const text = reply.groups
    .flatMap((group) => (group.kind === "text" ? [group.text] : []))
    .join("\n\n");
  return text.trim() ? { id: reply.id, text } : null;
}

/**
 * Reads the reply to each message sent from here as it finishes, while `on`. Call the function it
 * returns inside the tap that sends: phones only play what a tap started.
 */
export function useReadReplies({
  on,
  calling,
  platform,
  chat,
  entries,
  read,
}: {
  on: boolean;
  /** A call holds the speaker and says its replies itself. */
  calling: boolean;
  platform: VoicePlatform;
  chat: Pick<ChatState, "ended" | "turn" | "pending">;
  entries: readonly TimelineEntry[];
  read: (reply: { id: string; text: string }) => void;
}): () => void {
  const since = useRef<number | null>(null);
  const reads = on && !calling;
  const { ended, turn, pending } = chat;
  useEffect(() => {
    if (since.current === null) return;
    const reply = reads ? replyToRead({ ended, turn, pending }, entries, since.current) : null;
    if (reply === "wait") return;
    since.current = null;
    if (reply) read(reply);
    else dropReady();
  }, [reads, ended, turn, pending, entries, read]);
  useEffect(() => dropReady, []);
  return useCallback(() => {
    if (!reads) return;
    since.current = Date.now();
    readyToRead(platform);
  }, [reads, platform]);
}
