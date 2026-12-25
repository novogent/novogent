import { NoSuchBot, routineHooks } from "@novogent/hermes";

import { runHookAction } from "../company/ability-dispatch";
import { BindingError } from "../company/bindings";
import { hookAction, hookHeaders, readHookBody } from "../company/hook-actions";
import type { CompanySource } from "../company/installations";
import { COMPANY_BOT_ID } from "../schemas/bot-id";
import { countedCall, hasWebhook, recordCall } from "./calls";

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

  const routine = { botId: bot, routineId: hook };
  /** Keeps a call that got no answer from Hermes, for a routine that has a webhook. */
  const note = async (outcome: "refused" | "undelivered") => {
    if (await hasWebhook(source.db, routine))
      await recordCall(source.db, routine, false, {
        event: null,
        outcome,
        reason: outcome === "refused" ? "form" : null,
        rule: null,
      });
  };
  const body = await readHookBody(request).catch(() => undefined);
  if (body === undefined) return json(400, { error: "Bad request" });
  if (!body) {
    await note("refused").catch(() => undefined);
    return json(413, { error: "Payload too large" });
  }
  const action = hookAction.safeParse({
    op: "forward",
    routineId: hook,
    recent: 0,
    headers: hookHeaders(request.headers),
    body: body.toString("base64"),
  });
  if (!action.success || action.data.op !== "forward") return json(400, { error: "Bad request" });
  const forward = action.data;
  try {
    const reply = await countedCall(
      source.db,
      routine,
      false,
      (recent) => runHookAction(source, bot, { ...forward, recent }, request.signal),
      (answer) => (answer.op === "forward" ? answer.result.fate : null),
    );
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
    await note("undelivered").catch(() => undefined);
    return json(503, { error: "Delivery unknown" });
  }
}
