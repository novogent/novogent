import { onlineManager } from "@tanstack/react-query";

import { SERVER_URL } from "./server-url";

/** While the device says it has no network, the server is asked again this often. */
const ASK_EVERY_MS = 5_000;
const ANSWER_WITHIN_MS = 3_000;

let started = false;
let online = true;
const listeners = new Set<() => void>();
const returns = new Set<() => void>();

/** Whether the server answers at all; what it answers does not matter. */
const answers = () =>
  fetch(`${SERVER_URL}/api/health`, {
    cache: "no-store",
    signal: AbortSignal.timeout(ANSWER_WITHIN_MS),
  }).then(
    () => true,
    () => false,
  );

function set(next: boolean): void {
  if (next === online) return;
  online = next;
  onlineManager.setOnline(next);
  for (const listener of listeners) listener();
}

/**
 * Follows whether this page can reach its server. A browser says it is offline when the device has
 * no network, but a server on the same computer needs none, so the server is asked before the app
 * says that it is offline, and again while the device still has no network.
 */
export function startNetwork(): void {
  if (started) return;
  started = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const ask = async () => {
    clearTimeout(timer);
    const reached = await answers();
    if (navigator.onLine) return;
    const back = reached && !online;
    set(reached);
    if (back) for (const listener of returns) listener();
    clearTimeout(timer);
    timer = setTimeout(() => void ask(), ASK_EVERY_MS);
  };
  // The library would otherwise follow the browser's word alone.
  onlineManager.setEventListener(() => undefined);
  window.addEventListener("offline", () => void ask());
  window.addEventListener("online", () => {
    clearTimeout(timer);
    set(true);
    for (const listener of returns) listener();
  });
  if (!navigator.onLine) void ask();
}

/** Whether the server can be reached, as far as the device and the server's last answer say. */
export const isOnline = (): boolean => online;

/** Calls `heard` whenever `isOnline` changes; returns what stops it. */
export function onNetworkChange(heard: () => void): () => void {
  listeners.add(heard);
  return () => listeners.delete(heard);
}

/** Calls `heard` when the network is back, also after a loss too short to show; returns what stops it. */
export function onNetworkBack(heard: () => void): () => void {
  returns.add(heard);
  return () => returns.delete(heard);
}
