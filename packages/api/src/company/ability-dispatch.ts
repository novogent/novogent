import type { MessagingAction, MessagingResult } from "./messaging-actions";
import { NoSuchBot } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";

import type { ComputerAction, ComputerResult } from "./computer-actions";

import type { SpeechAction, SpeechResult } from "./speech-actions";
import type { ConnectionAction, ConnectionResult } from "./connection-actions";

import type { ScanAction, ScanResult } from "./scan-actions";

import type { PasswordAction, PasswordResult } from "./password-actions";
import { BindingError } from "./bindings";
import { selectedHome, type CompanySource } from "./installations";
import { locateProfile } from "./profile-dispatch";
import { executeAbility, type AbilityRequest } from "./ability-actions";
import type { ToolAction, ToolResult } from "./tool-actions";
import type { SkillAction, SkillResult } from "./skill-actions";

async function atBot(
  source: CompanySource,
  id: string,
  request: AbilityRequest,
  signal?: AbortSignal,
) {
  const target = await locateProfile(source, id).catch((error: unknown) => {
    if (error instanceof NoSuchBot || error instanceof BindingError || error instanceof ORPCError)
      throw error;
    throw new BindingError("unreachable");
  });
  signal?.throwIfAborted();
  const reply =
    target.kind === "remote"
      ? await target.home.ability(target.bot, request, signal)
      : await executeAbility(target.hub, target.bot.profile.name, request);
  await target.verify();
  return reply;
}

export async function runPasswordAction(
  source: CompanySource,
  id: string,
  action: PasswordAction,
  signal?: AbortSignal,
): Promise<PasswordResult> {
  const reply = await atBot(source, id, { kind: "password", action }, signal);
  if (reply.kind !== "password" || reply.result.op !== action.op)
    throw new BindingError("mismatch");
  return reply.result;
}

export async function runScanAction(
  source: CompanySource,
  id: string,
  action: ScanAction,
  signal?: AbortSignal,
): Promise<ScanResult> {
  const reply = await atBot(source, id, { kind: "scan", action }, signal);
  if (reply.kind !== "scan" || reply.result.op !== action.op) throw new BindingError("mismatch");
  return reply.result;
}

export async function runConnectionAction(
  source: CompanySource,
  id: string,
  action: ConnectionAction,
  signal?: AbortSignal,
): Promise<ConnectionResult> {
  const reply = await atBot(source, id, { kind: "connection", action }, signal);
  if (reply.kind !== "connection" || reply.result.op !== action.op)
    throw new BindingError("mismatch");
  return reply.result;
}

export async function runSpeechAction(
  source: CompanySource,
  id: string,
  action: SpeechAction,
  signal?: AbortSignal,
): Promise<SpeechResult> {
  const reply = await atBot(source, id, { kind: "speech", action }, signal);
  if (reply.kind !== "speech" || reply.result.op !== action.op) throw new BindingError("mismatch");
  return reply.result;
}

export async function runComputerAction(
  source: CompanySource,
  id: string,
  action: ComputerAction,
  signal?: AbortSignal,
): Promise<ComputerResult> {
  const reply = await atBot(source, id, { kind: "computer", action }, signal);
  if (reply.kind !== "computer" || (reply.result.op !== "refused" && reply.result.op !== action.op))
    throw new BindingError("mismatch");
  return reply.result;
}

export async function runMessagingAction(
  source: CompanySource,
  id: string,
  action: MessagingAction,
  signal?: AbortSignal,
): Promise<MessagingResult> {
  const reply = await atBot(source, id, { kind: "messaging", action }, signal);
  if (reply.kind !== "messaging" || reply.result.op !== action.op)
    throw new BindingError("mismatch");
  return reply.result;
}

export async function runToolAction(
  source: CompanySource,
  id: string,
  action: ToolAction,
  signal?: AbortSignal,
): Promise<ToolResult> {
  const reply = await atBot(source, id, { kind: "tool", action }, signal);
  if (reply.kind !== "tool" || reply.result.op !== action.op) throw new BindingError("mismatch");
  return reply.result;
}

function matched<T extends SkillAction["op"]>(
  result: SkillResult,
  op: T,
): result is Extract<SkillResult, { op: T }> {
  return result.op === op;
}

export async function runSkillAction<T extends SkillAction>(
  source: CompanySource,
  id: string,
  action: T,
  signal?: AbortSignal,
): Promise<Extract<SkillResult, { op: T["op"] }>> {
  const reply = await atBot(source, id, { kind: "skill", action }, signal);
  if (reply.kind !== "skill" || !matched<T["op"]>(reply.result, action.op))
    throw new BindingError("mismatch");
  return reply.result;
}

export async function readCapabilities(source: CompanySource, home: string, signal?: AbortSignal) {
  const target = await selectedHome(source, home);
  const request = { kind: "capabilities" } as const;
  const reply =
    target.kind === "remote"
      ? await target.home.ability(target.bot, request, signal)
      : await executeAbility(target.hub, "default", request);
  await target.verify();
  if (reply.kind !== "capabilities") throw new BindingError("mismatch");
  return reply.result;
}
