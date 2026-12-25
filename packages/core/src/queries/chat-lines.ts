import type { ChatInfo } from "@novogent/api/schemas/chat";
import type { MemoryStanding } from "@novogent/api/schemas/missing-parts";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

import { costlyReply } from "../index.ts";

// The lines over a message box that the person can close. What was closed is remembered while the app
// is open, by chat and by what the line was about, so a new reason shows again.

const closed = new Map<string, string>();
const listeners = new Set<() => void>();
const listen = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** Whether the person closed the line `name` for its `reason`, and closing it. */
export function useClosedLine(name: string, reason: string | null): [boolean, () => void] {
  const held = useSyncExternalStore(
    listen,
    () => closed.get(name) ?? null,
    () => null,
  );
  const close = useCallback(() => {
    if (reason === null) return;
    closed.set(name, reason);
    for (const listener of listeners) listener();
  }, [name, reason]);
  return [reason !== null && held === reason, close];
}

/**
 * What a chat says of the Bot's memory: that it is silent, once per outage however many chats show
 * it, or afterwards that something said meanwhile was not saved. Null while there is nothing to say.
 */
export function useMemoryLine(
  botId: string,
  { since, lost }: MemoryStanding,
): { kind: "silent" | "lost"; close: () => void } | null {
  const silence = useClosedLine("memory", since === null ? null : String(since));
  const loss = useClosedLine(`memory-lost:${botId}`, lost === null ? null : String(lost));
  const kind = since !== null ? "silent" : lost !== null ? "lost" : null;
  const [hidden, close] = kind === "silent" ? silence : loss;
  return kind === null || hidden ? null : { kind, close };
}

/** True once `moment` (ms) has passed; the longest a timer sleeps is past any cache's life. */
function usePassed(moment: number | undefined): boolean {
  const [, tick] = useState(0);
  const left = moment === undefined ? 0 : moment - Date.now();
  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(() => tick((count) => count + 1), Math.min(left, 2 ** 31 - 1));
    return () => clearTimeout(timer);
  }, [left, moment]);
  return moment !== undefined && left <= 0;
}

/**
 * What the next reply of a chat costs to begin, when the person should know before sending; null
 * otherwise. Closing it lasts until the next reply, which warms the cache again.
 */
export function useCostlyReply(
  chat: string,
  info: ChatInfo,
): { usd: number; close: () => void } | null {
  const cold = usePassed(info.cacheWarmUntil);
  const [hidden, close] = useClosedLine(`cost:${chat}`, String(info.cacheWarmUntil ?? ""));
  const usd = cold ? costlyReply(info, Date.now()) : null;
  return usd === null || hidden ? null : { usd, close };
}
