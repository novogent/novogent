import { randomBytes } from "node:crypto";

import {
  HermesApiError,
  hookRules,
  routineHooks,
  routines,
  type BotConnection,
  type HermesHub,
} from "@novogent/hermes";
import { z } from "zod";

import {
  hookEventSchema,
  hookListenerSchema,
  hookRuleSchema,
  hookTrialSchema,
  routineCallSchema,
  routineHookSchema,
  sampleOf,
  saveHookInputSchema,
  tryHookInputSchema,
} from "../schemas/routines";
import { secret } from "../schemas/secret";
import { BindingError } from "./bindings";

const MAX_BODY_BYTES = 1_048_576;
const FORWARD_MS = 15_000;

// Hermes's signature, delivery identity and event selectors. Cookies, session credentials,
// proxy headers and arbitrary caller-supplied headers stay at the company boundary.
const headers = new Set([
  "content-type",
  "x-webhook-signature-v2",
  "x-webhook-timestamp",
  "x-hub-signature-256",
  "x-github-event",
  "x-github-delivery",
  "x-gitlab-token",
  "x-gitlab-event",
  "linear-signature",
  "webhook-id",
  "webhook-timestamp",
  "webhook-signature",
  "svix-id",
  "svix-timestamp",
  "svix-signature",
  "x-request-id",
]);

export function hookHeaders(input: Headers) {
  const kept: Record<string, string> = {};
  input.forEach((value, name) => {
    if (headers.has(name)) kept[name] = value;
  });
  return kept;
}

const routineId = z.string().regex(routineHooks.JOB_ID);
const port = z.int().min(1).max(65535).optional();
/** The runs this webhook started within the last hour, which only the company server knows. */
const recent = z.int().min(0);
const forward = z.strictObject({
  op: z.literal("forward"),
  routineId,
  recent,
  headers: secret(
    z.record(
      z.string().refine((name) => headers.has(name)),
      z
        .string()
        .max(8192)
        .regex(/^[\t\x20-\x7e]*$/),
    ),
  ),
  body: secret(
    z
      .string()
      .max(Math.ceil(MAX_BODY_BYTES / 3) * 4)
      .refine((body) => {
        const bytes = Buffer.from(body, "base64");
        return bytes.length <= MAX_BODY_BYTES && bytes.toString("base64") === body;
      }),
  ),
});

export const hookAction = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("read"), routineId }),
  saveHookInputSchema
    .omit({ botId: true })
    .strict()
    .extend({ op: z.literal("save"), routineId, port }),
  z.strictObject({ op: z.literal("setOn"), routineId, on: z.boolean(), port }),
  tryHookInputSchema
    .omit({ botId: true })
    .strict()
    .extend({ op: z.literal("try"), routineId, recent }),
  forward,
]);
export type HookAction = z.infer<typeof hookAction>;

const refused = z.strictObject({ status: z.enum(["missing", "refused"]) });
const current = z.strictObject({
  status: z.literal("ok"),
  hook: routineHookSchema.shape.hook.unwrap().omit({ path: true }).strict().nullable(),
  listener: hookListenerSchema,
});
const saved = current.extend({
  secret: secret(
    z
      .string()
      .regex(/^[A-Za-z0-9_-]{43}$/)
      .nullable(),
  ),
});
const delivery = z.object({
  status: z.enum(["accepted", "queued", "duplicate", "ignored", "coalesced"]),
  /** Set when a filter, not the event's kind, left the call out. */
  reason: z.string().optional().catch(undefined),
  /** The calls that wait for one run with this one; 0 when this one filled the batch and began it. */
  pending: z.number().optional().catch(undefined),
});
/** What became of the call, for the routine's list of calls. No word of the call is in it. */
const fate = z.strictObject({
  event: z.string().max(64).nullable(),
  outcome: routineCallSchema.shape.outcome,
  reason: routineCallSchema.shape.reason,
  rule: hookRuleSchema.strict().nullable(),
});
export type CallFate = z.infer<typeof fate>;
export const hookResult = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("read"), result: z.union([current, refused]) }),
  z.strictObject({ op: z.literal("save"), result: z.union([saved, refused]) }),
  z.strictObject({ op: z.literal("setOn"), result: z.union([current, refused]) }),
  z.strictObject({
    op: z.literal("try"),
    result: z.union([
      z.strictObject({ status: z.literal("ok"), trial: hookTrialSchema, fate: fate.nullable() }),
      refused,
    ]),
  }),
  z.strictObject({
    op: z.literal("forward"),
    result: z.union([
      z.strictObject({
        code: z.union([z.literal(200), z.literal(202)]),
        status: z.enum(["accepted", "duplicate", "ignored", "coalesced"]),
        fate,
      }),
      z.strictObject({
        code: z.int().min(400).max(599),
        status: z.enum(["rejected", "unknown", "unavailable"]),
        /** Null for a webhook that is not there, which has no list of calls. */
        fate: fate.nullable(),
      }),
    ]),
  }),
]);
export type HookResult = z.infer<typeof hookResult>;

/** Check actual bytes even when no content length was declared. */
export async function readHookBody(message: Request | Response, limit = MAX_BODY_BYTES) {
  if (Number(message.headers.get("content-length")) > limit) return null;
  const reader = message.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return Buffer.concat(parts, size);
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    parts.push(value);
  }
}

/** A call's body as Hermes reads it, JSON or a form; null when it is neither. */
function callOf(body: string): Record<string, unknown> | null {
  const text = Buffer.from(body, "base64").toString("utf8");
  const read = sampleOf(text);
  if (read) return read;
  const form = Object.fromEntries(new URLSearchParams(text));
  return Object.keys(form).length > 0 ? form : null;
}

/** The kind of event the call names, as Hermes reads it; null for none and for one no service names so. */
function eventOf(headers: Record<string, string>, call: Record<string, unknown> | null) {
  const named =
    headers["x-github-event"] ||
    headers["x-gitlab-event"] ||
    call?.["event_type"] ||
    call?.["type"];
  return hookEventSchema.safeParse(named).data ?? null;
}

const nothing = (
  outcome: CallFate["outcome"],
  reason: CallFate["reason"],
  event: string | null = null,
): CallFate => ({ event, outcome, reason, rule: null });

/** Why Hermes refused a call to a webhook that is there. It answers a wrong signature with 404. */
const REFUSALS: Record<number, CallFate["reason"]> = {
  400: "form",
  403: "off",
  404: "signature",
  413: "form",
  429: "busy",
};

async function deliver(
  hub: HermesHub,
  bot: BotConnection,
  action: Pick<z.infer<typeof forward>, "routineId" | "headers" | "body" | "recent">,
  hook: routineHooks.RoutineHook,
  listener: routineHooks.Listener,
): Promise<Extract<HookResult, { op: "forward" }>["result"]> {
  const lost = nothing("undelivered", null);
  const address = await routineHooks.listenerAddress(hub, listener);
  if (!address || !hub.isCurrent(bot)) return { code: 503, status: "unavailable", fate: lost };
  const call = callOf(action.body);
  const event = eventOf(action.headers, call);
  if (
    hook.on &&
    !(await routineHooks.mayBeSigned(hub, bot.profile, action.routineId, {
      headers: action.headers,
      body: Buffer.from(action.body, "base64"),
    }))
  )
    return { code: 404, status: "rejected", fate: nothing("refused", "signature") };
  // Hermes limits calls a minute, not runs an hour. A service that tries again later gets through.
  if (hook.on && action.recent >= hook.perHour)
    return { code: 429, status: "rejected", fate: nothing("limited", null) };
  const { profile } = bot;
  const name = routineHooks.hookName(profile, action.routineId);
  try {
    const reply = await fetch(`${address}/p/${profile}/webhooks/${name}`, {
      method: "POST",
      headers: action.headers,
      body: Buffer.from(action.body, "base64"),
      redirect: "error",
      signal: AbortSignal.timeout(FORWARD_MS),
    });
    const code = reply.status;
    if (code !== 200 && code !== 202) {
      await reply.body?.cancel();
      // The words of a call nobody vouched for are not kept, its event's name included.
      if (code >= 400 && code < 500)
        return { code, status: "rejected", fate: nothing("refused", REFUSALS[code] ?? null) };
      return { code: 503, status: "unknown", fate: lost };
    }
    // Never return the listener's headers, event payload or delivery identity to a sender.
    const body = await readHookBody(reply, 16_384);
    if (body) {
      const result = delivery.safeParse(JSON.parse(body.toString("utf8")));
      if (result.success) {
        const { status, reason, pending = 1 } = result.data;
        const missed =
          status === "ignored" && reason === "filter" && call
            ? hookRules.failedRule(hook.rules, call)
            : null;
        const fates: Record<typeof status, CallFate> = {
          accepted: nothing("started", null, event),
          queued: nothing(pending === 1 ? "started" : "joined", null, event),
          coalesced: nothing("joined", null, event),
          duplicate: nothing("repeated", null, event),
          ignored: {
            ...nothing("skipped", reason === "filter" ? "rule" : "event", event),
            rule: missed === null ? null : (hook.rules[missed] ?? null),
          },
        };
        return {
          code,
          status: status === "queued" ? "accepted" : status,
          fate: fates[status],
        };
      }
    }
  } catch {
    // The listener may already have fired the routine.
  }
  return { code: 503, status: "unknown", fate: lost };
}

const starting = new WeakMap<HermesHub, number>();
const STARTING_MS = 60_000;

async function show(
  hub: HermesHub,
  hook: routineHooks.RoutineHook | null,
  known?: routineHooks.Listener,
): Promise<z.infer<typeof current>> {
  const listener = known ?? (await routineHooks.readListener(hub));
  const state = !listener.enabled
    ? "off"
    : (await routineHooks.listening(hub, listener))
      ? "listening"
      : Date.now() - (starting.get(hub) ?? 0) < STARTING_MS
        ? "starting"
        : "waiting";
  return {
    status: "ok",
    hook: hook && {
      on: hook.on,
      signer: hook.signer,
      events: hook.events,
      rules: hook.rules,
      perHour: hook.perHour,
    },
    listener: state,
  };
}

async function open(hub: HermesHub, bot: BotConnection, preferred?: number) {
  const result = await routineHooks.openListener(hub, bot.profile, preferred);
  if (!hub.isCurrent(bot)) throw new BindingError("changed");
  if (result === "starting") starting.set(hub, Date.now());
  else starting.delete(hub);
}

export async function executeHook(
  hub: HermesHub,
  profile: string,
  action: HookAction,
): Promise<HookResult> {
  const { op, routineId } = action;
  try {
    const bot = hub.bot(profile);
    await new routines.HermesRoutines(hub.api).get(profile, routineId);
    const listener = await routineHooks.readListener(hub);
    if (listener.staticRoutes.includes(routineHooks.hookName(profile, routineId)))
      throw new routineHooks.HookRefused();
    const existing = await routineHooks.readHook(hub, profile, routineId);
    if (!hub.isCurrent(bot)) throw new BindingError("changed");
    switch (op) {
      case "read":
        return { op, result: await show(hub, existing, listener) };
      case "forward":
        if (!existing) return { op, result: { code: 404, status: "rejected", fate: null } };
        return { op, result: await deliver(hub, bot, action, existing, listener) };
      case "try": {
        const payload = sampleOf(action.sample);
        if (!existing || !payload) return { op, result: { status: "missing" } };
        if (!existing.on || !(await routineHooks.listening(hub, listener)))
          return { op, result: { status: "ok", trial: "off", fate: null } };
        const { headers, body } = await routineHooks.sampleCall(
          hub,
          profile,
          routineId,
          existing.signer,
          action.event,
          payload,
        );
        const sent = await deliver(
          hub,
          bot,
          {
            routineId,
            headers,
            body: Buffer.from(body).toString("base64"),
            recent: action.recent,
          },
          existing,
          listener,
        );
        const { fate } = sent;
        if (sent.status === "unavailable")
          return { op, result: { status: "ok", trial: "off", fate: null } };
        if (fate?.outcome === "limited")
          return { op, result: { status: "ok", trial: "limited", fate } };
        if (sent.status === "ignored")
          return {
            op,
            result: { status: "ok", trial: fate?.reason === "rule" ? "skipped" : "ignored", fate },
          };
        if (sent.status === "rejected") return { op, result: { status: "refused" } };
        // The listener may have started the routine without saying so.
        if (sent.status === "unknown") throw new BindingError("unreachable");
        return { op, result: { status: "ok", trial: "started", fate } };
      }
      case "save": {
        routineHooks.assertSigningSecret(action.secret);
        const made =
          !action.secret && (!existing || action.newSecret)
            ? randomBytes(32).toString("base64url")
            : null;
        const value = action.secret ?? made;
        await open(hub, bot, action.port);
        await routineHooks.saveHook(hub, profile, routineId, {
          signer: action.signer,
          events: action.events,
          rules: action.rules ?? existing?.rules ?? [],
          perHour: action.perHour ?? existing?.perHour ?? routineHooks.RUNS_PER_HOUR,
          ...(value ? { secret: value } : {}),
        });
        const hook = await routineHooks.readHook(hub, profile, routineId);
        if (!hook) throw new routineHooks.HookRefused();
        return { op, result: { ...(await show(hub, hook)), secret: made } };
      }
      case "setOn": {
        if (!existing) return { op, result: { status: "missing" } };
        if (action.on) await open(hub, bot, action.port);
        await routineHooks.setHookOn(hub, profile, routineId, action.on);
        return {
          op,
          result: await show(hub, await routineHooks.readHook(hub, profile, routineId)),
        };
      }
    }
  } catch (error) {
    const missing =
      error instanceof routines.RoutineNotFoundError ||
      (error instanceof HermesApiError && error.status === 404);
    const refused =
      error instanceof routineHooks.HookRefused ||
      (error instanceof HermesApiError && [400, 409, 422].includes(error.status));
    if (op === "forward") {
      return missing || refused
        ? { op, result: { code: 404, status: "rejected", fate: null } }
        : { op, result: { code: 503, status: "unavailable", fate: nothing("undelivered", null) } };
    }
    if (missing || refused) return { op, result: { status: missing ? "missing" : "refused" } };
    if (error instanceof BindingError) throw error;
    throw new BindingError("unreachable");
  }
}
