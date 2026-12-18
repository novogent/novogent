import { PROFILE_NAME, routineHooks, type HermesHub } from "@novogent/hermes";

/** Where the server takes a routine's webhook calls: `/hooks/<bot>/<route>`. */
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

let known: { hub: HermesHub; listener: routineHooks.Listener; at: number } | null = null;

async function listenerOf(hub: HermesHub, fresh: boolean): Promise<routineHooks.Listener> {
  if (!fresh && known?.hub === hub && Date.now() - known.at < LISTENER_KEEP_MS)
    return known.listener;
  const listener = await routineHooks.readListener(hub);
  known = { hub, listener, at: Date.now() };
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
 * profile (`/p/<bot>/webhooks/<route>`). It needs no session: Hermes refuses a call without the
 * route's signature with the same 404 as an unknown route, limits each route to 30 calls a minute,
 * drops repeats and fires the routine. Its answer comes back as it is.
 */
export async function forwardHook(
  request: Request,
  { bot, hook, hermes }: { bot: string; hook: string; hermes: () => Promise<HermesHub> },
): Promise<Response> {
  if (!PROFILE_NAME.test(bot) || !routineHooks.HOOK_NAME.test(hook))
    return json(404, { error: "Not found" });
  const body = await readBody(request);
  if (!body) return json(413, { error: "Payload too large" });

  const headers = new Headers();
  request.headers.forEach((value, name) => {
    if (!KEPT_BACK.has(name.toLowerCase())) headers.set(name, value);
  });
  const hub = await hermes();
  for (const fresh of [false, true]) {
    const listener = await listenerOf(hub, fresh);
    const target = `http://${routineHooks.hostPart(listener.host)}:${listener.port}/p/${bot}/webhooks/${hook}`;
    try {
      const answer = await fetch(target, {
        method: "POST",
        headers,
        body,
        redirect: "manual",
        signal: AbortSignal.timeout(FORWARD_MS),
      });
      return new Response(await answer.arrayBuffer(), {
        status: answer.status,
        headers: {
          "content-type": answer.headers.get("content-type") ?? "application/json",
          "cache-control": "no-store",
        },
      });
    } catch {
      // Not listening at the address read last time; read it again once.
    }
  }
  return json(503, { error: "Not listening" });
}
