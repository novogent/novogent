import type { AccessRequest } from "@novogent/api/schemas/messaging";

/**
 * How long an allowed request stays on screen as "{Name} can message {Bot}" with its Undo before it
 * goes; the Bot's messaging page removes the person later.
 */
export const RECEIPT_MS = 6000;

/** A waiting request, or one just allowed that still shows its receipt. */
export type ShownRequest = AccessRequest & { allowed: boolean };

const keyOf = (request: Pick<AccessRequest, "botId" | "platform" | "requestId">) =>
  `${request.botId}\n${request.platform}\n${request.requestId}`;

/**
 * The requests to show, newest first: the waiting ones without those put aside on this device,
 * plus any just allowed (kept in place for their receipt). Ties keep a stable order, so a re-read
 * never reorders cards.
 */
export function shownRequests(
  waiting: readonly AccessRequest[],
  allowed: readonly AccessRequest[],
  hidden: ReadonlySet<string> = new Set(),
  botId?: string,
): ShownRequest[] {
  const allowedKeys = new Set(allowed.map(keyOf));
  const seen = new Set<string>();
  const out: ShownRequest[] = [];
  for (const request of [...allowed, ...waiting]) {
    const key = keyOf(request);
    if (seen.has(key) || (hidden.has(key) && !allowedKeys.has(key))) continue;
    if (botId !== undefined && request.botId !== botId) continue;
    seen.add(key);
    out.push({ ...request, allowed: allowedKeys.has(key) });
  }
  return out.sort(
    (a, b) =>
      b.at - a.at || a.botId.localeCompare(b.botId) || a.requestId.localeCompare(b.requestId),
  );
}

export { keyOf as requestKey };
