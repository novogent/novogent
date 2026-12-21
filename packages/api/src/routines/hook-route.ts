import { NoSuchBot, routineHooks } from "@novogent/hermes";

import { runHookAction } from "../company/ability-dispatch";
import { BindingError } from "../company/bindings";
import { hookAction, hookHeaders, readHookBody } from "../company/hook-actions";
import type { CompanySource } from "../company/installations";
import { COMPANY_BOT_ID } from "../schemas/bot-id";

/** Where the server takes a routine's webhook calls: `/hooks/<bot>/<routine>`. */
export const HOOK_PATH = "/hooks";
export const HOOK_ROUTE = `${HOOK_PATH}/:bot/:hook`;

const json = (status: number, body: Record<string, string>) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

/** Hermes verifies the unmodified signed bytes. A lost acknowledgement must never replay a job. */
export async function forwardHook(
  request: Request,
  source: CompanySource & { bot: string; hook: string },
): Promise<Response> {
  const { bot, hook } = source;
  if (!COMPANY_BOT_ID.test(bot) || !routineHooks.JOB_ID.test(hook))
    return json(404, { error: "Not found" });

  const body = await readHookBody(request).catch(() => undefined);
  if (body === undefined) return json(400, { error: "Bad request" });
  if (!body) return json(413, { error: "Payload too large" });
  const action = hookAction.safeParse({
    op: "forward",
    routineId: hook,
    headers: hookHeaders(request.headers),
    body: body.toString("base64"),
  });
  if (!action.success) return json(400, { error: "Bad request" });
  try {
    const reply = await runHookAction(source, bot, action.data, request.signal);
    if (reply.op !== "forward") throw new BindingError("mismatch");
    const { code, status } = reply.result;
    if (status === "unknown") return json(503, { error: "Delivery unknown" });
    if (status === "unavailable") return json(503, { error: "Unavailable" });
    if (status === "rejected")
      return json(code, { error: code === 404 ? "Not found" : "Rejected" });
    return json(code, { status });
  } catch (error) {
    if (
      error instanceof NoSuchBot ||
      (error instanceof BindingError && (error.reason === "unknown" || error.reason === "removed"))
    )
      return json(404, { error: "Not found" });
    return json(503, { error: "Delivery unknown" });
  }
}
