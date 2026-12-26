import type { MemoryAction, MemoryResult } from "./memory-actions";
import type { TemplateAction, TemplateResult } from "./template-actions";
import type { WakeAction, WakeResult } from "./wake-actions";

import type { HealthAction, HealthResult } from "./health-actions";
import type { AppAskAction, AppAskResult } from "./app-ask-actions";
import type { AppSourceAction, AppSourceResult } from "./app-source-actions";
import type { SentMailAction, SentMailResult } from "./sent-mail-actions";
import type { MailAction, MailResult } from "./mail-actions";
import type { MeetingAction, MeetingResult } from "./meeting-actions";

import type { BoardAction, BoardResult } from "./board-actions";
import type { RoomCopyAction, RoomCopyResult } from "./room-copy-actions";

import type { RoomAction, RoomResult } from "./room-actions";
import type { HookAction, HookResult } from "./hook-actions";
import type { RoutineAction, RoutineResult } from "./routine-actions";
import type { TeammateAction, TeammateResult } from "./teammate-actions";
import type { MessagingAction, MessagingResult } from "./messaging-actions";
import type { ChannelChatAction, ChannelChatResult } from "./channel-chat-actions";
import { NoSuchBot } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";

import type { ComputerAction, ComputerResult } from "./computer-actions";

import type { SpeechAction, SpeechResult } from "./speech-actions";
import type { ConnectionAction, ConnectionResult } from "./connection-actions";
import type { HostedAppAction, HostedAppResult } from "./hosted-app-actions";

import type { ScanAction, ScanResult } from "./scan-actions";

import type { PasswordAction, PasswordResult } from "./password-actions";
import { BindingError } from "./bindings";
import { selectedHome, type CompanySource } from "./installations";
import { locateProfile } from "./profile-dispatch";
import { executeAbility, type AbilityRequest } from "./ability-actions";
import type { PluginAction, PluginResult } from "./plugin-actions";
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
  if (reply.kind === "routine") {
    const result = reply.result;
    const jobs =
      result.op === "list"
        ? result.value.jobs
        : result.op === "recentRuns"
          ? result.value
          : result.op !== "error" && result.value && "job" in result.value
            ? [result.value]
            : [];
    if (jobs.some(({ job }) => job.profile !== target.bot.profile.name))
      throw new BindingError("mismatch");
  }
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

export async function runHostedAppAction<T extends HostedAppAction>(
  source: CompanySource,
  id: string,
  action: T,
  signal?: AbortSignal,
): Promise<Extract<HostedAppResult, { op: T["op"] }>> {
  const isAnswer = (result: HostedAppResult): result is Extract<HostedAppResult, { op: T["op"] }> =>
    result.op === action.op;
  const reply = await atBot(source, id, { kind: "hostedApp", action }, signal);
  if (reply.kind !== "hostedApp" || !isAnswer(reply.result)) throw new BindingError("mismatch");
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

export async function runChannelChatAction<T extends ChannelChatAction>(
  source: CompanySource,
  id: string,
  action: T,
): Promise<Extract<ChannelChatResult, { op: T["op"] }>> {
  const isAnswer = (
    result: ChannelChatResult,
  ): result is Extract<ChannelChatResult, { op: T["op"] }> => result.op === action.op;
  const reply = await atBot(source, id, { kind: "channelChat", action });
  if (reply.kind !== "channelChat" || !isAnswer(reply.result)) throw new BindingError("mismatch");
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

export async function runTeammateAction(
  source: CompanySource,
  id: string,
  action: TeammateAction,
  signal?: AbortSignal,
): Promise<TeammateResult> {
  const reply = await atBot(source, id, { kind: "teammate", action }, signal);
  if (reply.kind !== "teammate" || reply.result.op !== action.op)
    throw new BindingError("mismatch");
  return reply.result;
}

export async function runRoutineAction(
  source: CompanySource,
  id: string,
  action: RoutineAction,
  signal?: AbortSignal,
): Promise<RoutineResult> {
  const reply = await atBot(source, id, { kind: "routine", action }, signal);
  if (reply.kind !== "routine" || (reply.result.op !== "error" && reply.result.op !== action.op))
    throw new BindingError("mismatch");
  return reply.result;
}

export async function runHookAction(
  source: CompanySource,
  id: string,
  action: HookAction,
  signal?: AbortSignal,
): Promise<HookResult> {
  const reply = await atBot(source, id, { kind: "hook", action }, signal);
  if (reply.kind !== "hook" || reply.result.op !== action.op) throw new BindingError("mismatch");
  return reply.result;
}

export async function runRoomAction(
  source: CompanySource,
  id: string,
  action: RoomAction,
  signal?: AbortSignal,
): Promise<RoomResult> {
  const reply = await atBot(source, id, { kind: "room", action }, signal);
  if (reply.kind !== "room" || reply.result.op !== action.op) throw new BindingError("mismatch");
  return reply.result;
}

export async function runRoomCopyAction(
  source: CompanySource,
  id: string,
  action: RoomCopyAction,
  signal?: AbortSignal,
): Promise<RoomCopyResult> {
  const reply = await atBot(source, id, { kind: "roomCopy", action }, signal);
  if (reply.kind !== "roomCopy" || reply.result.op !== action.op)
    throw new BindingError("mismatch");
  return reply.result;
}

export async function runBoardAction(
  source: CompanySource,
  id: string,
  action: BoardAction,
  signal?: AbortSignal,
): Promise<BoardResult> {
  const reply = await atBot(source, id, { kind: "board", action }, signal);
  if (reply.kind !== "board" || reply.result.op !== action.op) throw new BindingError("mismatch");
  return reply.result;
}

export async function runAppSourceAction(
  source: CompanySource,
  id: string,
  action: AppSourceAction,
  signal?: AbortSignal,
): Promise<AppSourceResult> {
  const reply = await atBot(source, id, { kind: "appSource", action }, signal);
  if (reply.kind !== "appSource" || reply.result.op !== action.op)
    throw new BindingError("mismatch");
  return reply.result;
}

export async function runAppAskAction(
  source: CompanySource,
  id: string,
  action: AppAskAction,
  signal?: AbortSignal,
): Promise<AppAskResult> {
  const reply = await atBot(source, id, { kind: "appAsk", action }, signal);
  if (reply.kind !== "appAsk") throw new BindingError("mismatch");
  return reply.result;
}

export async function runSentMailAction<T extends SentMailAction>(
  source: CompanySource,
  id: string,
  action: T,
  signal?: AbortSignal,
): Promise<Extract<SentMailResult, { op: T["op"] }>> {
  const isAnswer = (result: SentMailResult): result is Extract<SentMailResult, { op: T["op"] }> =>
    result.op === action.op;
  const reply = await atBot(source, id, { kind: "sentMail", action }, signal);
  if (reply.kind !== "sentMail" || !isAnswer(reply.result)) throw new BindingError("mismatch");
  return reply.result;
}

export async function runMailAction<T extends MailAction>(
  source: CompanySource,
  id: string,
  action: T,
  signal?: AbortSignal,
): Promise<Extract<MailResult, { op: T["op"] }>> {
  const isAnswer = (result: MailResult): result is Extract<MailResult, { op: T["op"] }> =>
    result.op === action.op;
  const reply = await atBot(source, id, { kind: "mail", action }, signal);
  if (reply.kind !== "mail" || !isAnswer(reply.result)) throw new BindingError("mismatch");
  return reply.result;
}

export async function runMeetingAction<T extends MeetingAction>(
  source: CompanySource,
  id: string,
  action: T,
  signal?: AbortSignal,
): Promise<Extract<MeetingResult, { op: T["op"] }>> {
  const isAnswer = (result: MeetingResult): result is Extract<MeetingResult, { op: T["op"] }> =>
    result.op === action.op;
  const reply = await atBot(source, id, { kind: "meeting", action }, signal);
  if (reply.kind !== "meeting" || !isAnswer(reply.result)) throw new BindingError("mismatch");
  return reply.result;
}

export async function runHealthAction(
  source: CompanySource,
  id: string,
  action: HealthAction,
  signal?: AbortSignal,
): Promise<HealthResult> {
  const reply = await atBot(source, id, { kind: "health", action }, signal);
  if (reply.kind !== "health" || reply.result.op !== action.op) throw new BindingError("mismatch");
  return reply.result;
}

export async function runWakeAction(
  source: CompanySource,
  id: string,
  action: WakeAction,
  signal?: AbortSignal,
): Promise<WakeResult> {
  const reply = await atBot(source, id, { kind: "wake", action }, signal);
  if (reply.kind !== "wake" || reply.result.op !== action.op) throw new BindingError("mismatch");
  return reply.result;
}

export async function runMemoryAction(
  source: CompanySource,
  id: string,
  action: MemoryAction,
  signal?: AbortSignal,
): Promise<MemoryResult> {
  const reply = await atBot(source, id, { kind: "memory", action }, signal);
  if (reply.kind !== "memory" || reply.result.op !== action.op) throw new BindingError("mismatch");
  return reply.result;
}
export async function runTemplateAction(
  source: CompanySource,
  id: string,
  action: TemplateAction,
  signal?: AbortSignal,
): Promise<TemplateResult> {
  const reply = await atBot(source, id, { kind: "template", action }, signal);
  if (reply.kind !== "template" || reply.result.op !== action.op)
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

export async function runPluginAction<T extends PluginAction>(
  source: CompanySource,
  id: string,
  action: T,
  signal?: AbortSignal,
): Promise<Extract<PluginResult, { op: T["op"] }>> {
  const isAnswer = (result: PluginResult): result is Extract<PluginResult, { op: T["op"] }> =>
    result.op === action.op;
  const reply = await atBot(source, id, { kind: "plugin", action }, signal);
  if (reply.kind !== "plugin" || !isAnswer(reply.result)) throw new BindingError("mismatch");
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
