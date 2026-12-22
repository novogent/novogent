import { z } from "zod";

import { HermesApiError } from "./api";
import type { HermesHub } from "./hub";

// Hermes's own update of itself, through its API: whether a newer Hermes exists, starting
// `hermes update` (Hermes runs it apart from its API host, which the update restarts), following
// its log, and the two choices while it waits for running work: stop that work now, or cancel.

const checkSchema = z.object({
  update_available: z.boolean(),
  /** Hermes can update itself in place here; otherwise what runs it does (an image, a package manager). */
  can_apply: z.boolean().nullish(),
  current_version: z.string().nullish(),
  /** The version the update installs; none where Hermes follows a branch instead of releases. */
  source_version: z.string().nullish(),
  behind: z.number().nullish(),
  /** Hermes's words when the update belongs to something else. */
  message: z.string().nullish(),
});
export type HermesUpdate = z.infer<typeof checkSchema>;

/** Hermes checks its source (cached for a day, unless `fresh`), so this can take a few seconds. */
export function readUpdate(hub: HermesHub, fresh = false): Promise<HermesUpdate> {
  return hub.api.request("GET", "/api/hermes/update/check", {
    query: { force: fresh || undefined },
    schema: checkSchema,
    timeoutMs: 20_000,
  });
}

const startSchema = z.object({
  ok: z.boolean(),
  action_id: z.string().nullish(),
  message: z.string().nullish(),
});

/** How a start went: the run Hermes follows under `actionId`, or Hermes's words on why not. */
export type UpdateStart = { started: true; actionId: string } | { started: false; message: string };

/**
 * Starts `hermes update`, or joins the one already running. Hermes waits for running work to
 * finish before it changes anything, unless that work is stopped with {@link stopWorkAndUpdate}.
 */
export async function startUpdate(hub: HermesHub): Promise<UpdateStart> {
  const found = await hub.api.request("POST", "/api/hermes/update", {
    body: {},
    schema: startSchema,
  });
  if (found.ok && found.action_id) return { started: true, actionId: found.action_id };
  return { started: false, message: found.message?.trim() || "Hermes did not start the update." };
}

/** Hermes's refusal (409) of a choice the run has moved past: false, as the choice no longer applies. */
async function unlessMovedOn(call: Promise<unknown>): Promise<boolean> {
  try {
    await call;
    return true;
  } catch (error) {
    if (error instanceof HermesApiError && error.status === 409) return false;
    throw error;
  }
}

/** Stops the work a waiting update waits for, so it goes ahead now; false once it no longer waits. */
export function stopWorkAndUpdate(hub: HermesHub, actionId: string): Promise<boolean> {
  return unlessMovedOn(
    hub.api.request("POST", "/api/hermes/update", {
      body: { escalate: true, action_id: actionId },
      schema: z.object({ ok: z.boolean() }),
    }),
  );
}

/** Cancels an update that has not changed anything yet; false once it can no longer be cancelled. */
export function cancelUpdate(hub: HermesHub, actionId: string): Promise<boolean> {
  return unlessMovedOn(
    hub.api.request("POST", "/api/hermes/update/cancel", {
      body: { action_id: actionId },
      schema: z.object({ ok: z.boolean() }),
    }),
  );
}

const workSchema = z.object({
  /** The Bot (Hermes profile) doing it. */
  profile: z.string().nullish(),
  kind: z.string().nullish(),
  title: z.string().nullish(),
});

const receiptSchema = z.object({
  action_id: z.string().nullish(),
  /** `running`, `success`, `partial` (done, with something left for a person), `failed`, `refused`, `interrupted`. */
  outcome: z.string().nullish(),
  post_version: z.string().nullish(),
  user_action: z.object({ step: z.string().nullish(), reason: z.string().nullish() }).nullish(),
});

const runSchema = z.object({
  /** False also while a restarted API host has not yet seen the run end. */
  running: z.boolean(),
  exit_code: z.number().nullish(),
  lines: z.array(z.string()).nullish(),
  waiting_for_idle: z.boolean().nullish(),
  can_cancel: z.boolean().nullish(),
  cancelling: z.boolean().nullish(),
  cancelled: z.boolean().nullish(),
  wait_remaining_s: z.number().nullish(),
  active_work: z.array(workSchema).nullish(),
  receipt: receiptSchema.nullish(),
});
export type HermesUpdateRun = z.infer<typeof runSchema>;

/** Where the run `actionId` stands: its log, what it waits for, and its receipt once it has one. */
export function readUpdateRun(hub: HermesHub, actionId: string): Promise<HermesUpdateRun> {
  return hub.api.request("GET", "/api/actions/hermes-update/status", {
    query: { lines: 400, action_id: actionId },
    schema: runSchema,
  });
}
