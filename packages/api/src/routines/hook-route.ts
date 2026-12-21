import { NoSuchBot, routineHooks, type HermesHub } from "@novogent/hermes";

import { BindingError } from "../company/bindings";
import { profileName } from "../company/identity";
import { COMPANY_BOT_ID } from "../schemas/bot-id";

/** Where the server takes a routine's webhook calls: `/hooks/<bot>/<routine>`. */
export const HOOK_PATH = "/hooks";
export const HOOK_ROUTE = `${HOOK_PATH}/:bot/:hook`;

/** Hermes refuses a larger body unless the company raised its limit. */
const MAX_BODY_BYTES = 1_048_576;
const FORWARD_MS = 15_000;
/** The listener's address is read again after this, or at once when a call cannot reach it. */
const LISTENER_KEEP_MS = 30_000;

// Hop-by-hop headers and the caller's own credentials for this server stay here; everything else
// goes on, because Hermes's signature schemes and payload filters read the sender's headers.
const KEPT_BACK = new Set([
  "host",
  "connection",
  "keep-alive",
  "transfer-encoding",
  "upgrade",
  "te",
  "trailer",
  "proxy-authorization",
  "proxy-connection",
  "content-length",
  "cookie",
  "authorization",
]);

const json = (status: number, body: Record<string, string>) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

const listeners = new WeakMap<HermesHub, { listener: routineHooks.Listener; at: number }>();

async function listenerOf(hub: HermesHub): Promise<routineHooks.Listener> {
  const known = listeners.get(hub);
  if (known && Date.now() - known.at < LISTENER_KEEP_MS) return known.listener;
  const listener = await routineHooks.readListener(hub);
  listeners.set(hub, { listener, at: Date.now() });
  return listener;
}

/** The body up to the limit, or null when it is larger. */
async function readBody(request: Request): Promise<Uint8Array | null> {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BODY_BYTES) return null;
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    parts.push(value);
  }
  const body = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    body.set(part, at);
    at += part.byteLength;
  }
  return body;
}

/**
 * A call to a routine's webhook, passed to Hermes's listener on this machine under the Bot's
 * profile (`/p/<profile>/webhooks/<route>`). It needs no session: Hermes refuses a call without the
 * route's signature with the same 404 as an unknown route, limits each route to 30 calls a minute,
 * drops repeats and fires the routine. Its answer comes back as it is.
 */
export async function forwardHook(
  request: Request,
  {
    bot,
    hook,
    hermes,
  }: { bot: string; hook: string; hermes: (botId: string) => Promise<HermesHub> },
): Promise<Response> {
  if (!COMPANY_BOT_ID.test(bot) || !routineHooks.JOB_ID.test(hook))
    return json(404, { error: "Not found" });
  const body = await readBody(request);
  if (!body) return json(413, { error: "Payload too large" });

  const headers = new Headers();
  request.headers.forEach((value, name) => {
    if (!KEPT_BACK.has(name.toLowerCase())) headers.set(name, value);
  });
  let hub: HermesHub;
  let target: string;
  try {
    hub = await hermes(bot);
    const profile = profileName(hub, bot);
    const name = routineHooks.hookName(profile, hook);
    const listener = await listenerOf(hub);
    target = `http://${routineHooks.hostPart(listener.host)}:${listener.port}/p/${profile}/webhooks/${name}`;
  } catch (error) {
    if (
      error instanceof NoSuchBot ||
      (error instanceof BindingError && (error.reason === "unknown" || error.reason === "removed"))
    )
      return json(404, { error: "Not found" });
    return json(503, { error: "Unavailable" });
  }
  try {
    const answer = await fetch(target, {
      method: "POST",
      headers,
      body,
      redirect: "manual",
      signal: AbortSignal.timeout(FORWARD_MS),
    });
    return new Response(answer.body ? await answer.arrayBuffer() : null, {
      status: answer.status,
      headers: {
        "content-type": answer.headers.get("content-type") ?? "application/json",
        "cache-control": "no-store",
      },
    });
  } catch {
    // Hermes may have started the job before the reply was lost. Refresh on the next call only.
    listeners.delete(hub);
    return json(503, { error: "Delivery unknown" });
  }
}
