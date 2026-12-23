import { randomBytes } from "node:crypto";

import {
  HermesApiError,
  routineHooks,
  routines,
  type BotConnection,
  type HermesHub,
} from "@novogent/hermes";
import { z } from "zod";

import {
  hookListenerSchema,
  hookTrialSchema,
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
const forward = z.strictObject({
  op: z.literal("forward"),
  routineId,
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
    .extend({ op: z.literal("try"), routineId }),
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
const delivery = z.object({ status: z.enum(["accepted", "duplicate", "ignored", "coalesced"]) });
export const hookResult = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("read"), result: z.union([current, refused]) }),
  z.strictObject({ op: z.literal("save"), result: z.union([saved, refused]) }),
  z.strictObject({ op: z.literal("setOn"), result: z.union([current, refused]) }),
  z.strictObject({
    op: z.literal("try"),
    result: z.union([z.strictObject({ status: z.literal("ok"), trial: hookTrialSchema }), refused]),
  }),
  z.strictObject({
    op: z.literal("forward"),
    result: z.union([
      z.strictObject({
        code: z.union([z.literal(200), z.literal(202)]),
        status: delivery.shape.status,
      }),
      z.strictObject({
        code: z.int().min(400).max(599),
        status: z.enum(["rejected", "unknown", "unavailable"]),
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

async function deliver(
  hub: HermesHub,
  bot: BotConnection,
  action: Pick<z.infer<typeof forward>, "routineId" | "headers" | "body">,
  listener: routineHooks.Listener,
): Promise<Extract<HookResult, { op: "forward" }>["result"]> {
  const address = await routineHooks.listenerAddress(hub, listener);
  if (!address || !hub.isCurrent(bot)) return { code: 503, status: "unavailable" };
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
      if (code >= 400 && code < 500) return { code, status: "rejected" };
      return { code: 503, status: "unknown" };
    }
    // Never return the listener's headers, event payload or delivery identity to a sender.
    const body = await readHookBody(reply, 16_384);
    if (body) {
      const result = delivery.safeParse(JSON.parse(body.toString("utf8")));
      if (result.success) return { code, status: result.data.status };
    }
  } catch {
    // The listener may already have fired the routine.
  }
  return { code: 503, status: "unknown" };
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
    hook: hook && { on: hook.on, signer: hook.signer, events: hook.events },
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
        if (!existing) return { op, result: { code: 404, status: "rejected" } };
        return { op, result: await deliver(hub, bot, action, listener) };
      case "try": {
        const payload = sampleOf(action.sample);
        if (!existing || !payload) return { op, result: { status: "missing" } };
        if (!existing.on || !(await routineHooks.listening(hub, listener)))
          return { op, result: { status: "ok", trial: "off" } };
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
          { routineId, headers, body: Buffer.from(body).toString("base64") },
          listener,
        );
        if (sent.status === "unavailable") return { op, result: { status: "ok", trial: "off" } };
        if (sent.status === "ignored") return { op, result: { status: "ok", trial: "ignored" } };
        if (sent.status === "rejected") return { op, result: { status: "refused" } };
        // The listener may have started the routine without saying so.
        if (sent.status === "unknown") throw new BindingError("unreachable");
        return { op, result: { status: "ok", trial: "started" } };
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
        ? { op, result: { code: 404, status: "rejected" } }
        : { op, result: { code: 503, status: "unavailable" } };
    }
    if (missing || refused) return { op, result: { status: missing ? "missing" : "refused" } };
    if (error instanceof BindingError) throw error;
    throw new BindingError("unreachable");
  }
}
