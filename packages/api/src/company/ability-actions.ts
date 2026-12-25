import { memoryAction, memoryResult, executeMemory } from "./memory-actions";
import { templateAction, templateResult, executeTemplate } from "./template-actions";
import { wakeAction, wakeResult, executeWake } from "./wake-actions";

import { healthAction, healthResult, executeHealth } from "./health-actions";
import { appAskAction, appAskResult, executeAppAsk } from "./app-ask-actions";
import { appSourceAction, appSourceResult, executeAppSource } from "./app-source-actions";
import { sentMailAction, sentMailResult, executeSentMail } from "./sent-mail-actions";
import { mailAction, mailResult, executeMail } from "./mail-actions";
import { meetingAction, meetingResult, executeMeeting } from "./meeting-actions";

import { boardAction, boardResult, executeBoard } from "./board-actions";
import { roomCopyAction, roomCopyResult, executeRoomCopy } from "./room-copy-actions";

import { roomAction, roomResult, executeRoom } from "./room-actions";
import { hookAction, hookResult, executeHook } from "./hook-actions";
import { routineAction, routineResult, executeRoutine } from "./routine-actions";
import { teammateAction, teammateResult, executeTeammate } from "./teammate-actions";
import { messagingAction, messagingResult, executeMessaging } from "./messaging-actions";
import { channelChatAction, channelChatResult, executeChannelChat } from "./channel-chat-actions";
import { computerAction, computerResult, executeComputer } from "./computer-actions";

import { speechAction, speechResult, executeSpeech } from "./speech-actions";
import { connectionAction, connectionResult, executeConnection } from "./connection-actions";
import { hostedAppAction, hostedAppResult, executeHostedApp } from "./hosted-app-actions";

import { scanAction, scanResult, executeScan } from "./scan-actions";

import { passwordAction, passwordResult, executePassword } from "./password-actions";
import { knowledge, applyKnowledge } from "./knowledge";
import { novogentPlugin, type HermesHub } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { capabilitiesSchema } from "../schemas/capabilities";
import { pluginAction, pluginResult, executePlugin } from "./plugin-actions";
import { toolAction, toolResult, executeTool } from "./tool-actions";
import { skillAction, skillResult, executeSkill } from "./skill-actions";

export const abilityRequest = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("password"), action: passwordAction }),
  z.strictObject({ kind: z.literal("scan"), action: scanAction }),
  z.strictObject({ kind: z.literal("connection"), action: connectionAction }),
  z.strictObject({ kind: z.literal("hostedApp"), action: hostedAppAction }),
  z.strictObject({ kind: z.literal("speech"), action: speechAction }),
  z.strictObject({ kind: z.literal("computer"), action: computerAction }),
  z.strictObject({ kind: z.literal("messaging"), action: messagingAction }),
  z.strictObject({ kind: z.literal("channelChat"), action: channelChatAction }),
  z.strictObject({ kind: z.literal("teammate"), action: teammateAction }),
  z.strictObject({ kind: z.literal("routine"), action: routineAction }),
  z.strictObject({ kind: z.literal("hook"), action: hookAction }),
  z.strictObject({ kind: z.literal("room"), action: roomAction }),
  z.strictObject({ kind: z.literal("roomCopy"), action: roomCopyAction }),
  z.strictObject({ kind: z.literal("board"), action: boardAction }),
  z.strictObject({ kind: z.literal("appSource"), action: appSourceAction }),
  z.strictObject({ kind: z.literal("appAsk"), action: appAskAction }),
  z.strictObject({ kind: z.literal("sentMail"), action: sentMailAction }),
  z.strictObject({ kind: z.literal("mail"), action: mailAction }),
  z.strictObject({ kind: z.literal("meeting"), action: meetingAction }),
  z.strictObject({ kind: z.literal("health"), action: healthAction }),
  z.strictObject({ kind: z.literal("wake"), action: wakeAction }),
  z.strictObject({ kind: z.literal("memory"), action: memoryAction }),
  z.strictObject({ kind: z.literal("template"), action: templateAction }),
  z.strictObject({ kind: z.literal("tool"), action: toolAction }),
  z.strictObject({ kind: z.literal("plugin"), action: pluginAction }),
  z.strictObject({ kind: z.literal("skill"), action: skillAction }),
  z.strictObject({ kind: z.literal("capabilities") }),
  z.strictObject({ kind: z.literal("knowledge"), value: knowledge }),
]);
export const abilityReply = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("password"), result: passwordResult }),
  z.strictObject({ kind: z.literal("scan"), result: scanResult }),
  z.strictObject({ kind: z.literal("connection"), result: connectionResult }),
  z.strictObject({ kind: z.literal("hostedApp"), result: hostedAppResult }),
  z.strictObject({ kind: z.literal("speech"), result: speechResult }),
  z.strictObject({ kind: z.literal("computer"), result: computerResult }),
  z.strictObject({ kind: z.literal("messaging"), result: messagingResult }),
  z.strictObject({ kind: z.literal("channelChat"), result: channelChatResult }),
  z.strictObject({ kind: z.literal("teammate"), result: teammateResult }),
  z.strictObject({ kind: z.literal("routine"), result: routineResult }),
  z.strictObject({ kind: z.literal("hook"), result: hookResult }),
  z.strictObject({ kind: z.literal("room"), result: roomResult }),
  z.strictObject({ kind: z.literal("roomCopy"), result: roomCopyResult }),
  z.strictObject({ kind: z.literal("board"), result: boardResult }),
  z.strictObject({ kind: z.literal("appSource"), result: appSourceResult }),
  z.strictObject({ kind: z.literal("appAsk"), result: appAskResult }),
  z.strictObject({ kind: z.literal("sentMail"), result: sentMailResult }),
  z.strictObject({ kind: z.literal("mail"), result: mailResult }),
  z.strictObject({ kind: z.literal("meeting"), result: meetingResult }),
  z.strictObject({ kind: z.literal("health"), result: healthResult }),
  z.strictObject({ kind: z.literal("wake"), result: wakeResult }),
  z.strictObject({ kind: z.literal("memory"), result: memoryResult }),
  z.strictObject({ kind: z.literal("template"), result: templateResult }),
  z.strictObject({ kind: z.literal("tool"), result: toolResult }),
  z.strictObject({ kind: z.literal("plugin"), result: pluginResult }),
  z.strictObject({ kind: z.literal("skill"), result: skillResult }),
  z.strictObject({ kind: z.literal("capabilities"), result: capabilitiesSchema }),
  z.strictObject({ kind: z.literal("knowledge"), revision: z.string().regex(/^[0-9a-f]{64}$/) }),
]);
export type AbilityRequest = z.infer<typeof abilityRequest>;
export type AbilityReply = z.infer<typeof abilityReply>;

export async function executeAbility(
  hub: HermesHub,
  profile: string,
  input: AbilityRequest,
  signal?: AbortSignal,
  lifetime?: AbortSignal,
): Promise<AbilityReply> {
  const { kind } = input;
  switch (kind) {
    case "password":
      return { kind, result: await executePassword(hub, profile, input.action) };
    case "scan":
      return { kind, result: await executeScan(hub, profile, input.action) };
    case "connection":
      return { kind, result: await executeConnection(hub, profile, input.action, lifetime) };
    case "hostedApp":
      return { kind, result: await executeHostedApp(hub, profile, input.action) };
    case "speech":
      return { kind, result: await executeSpeech(hub, profile, input.action, lifetime) };
    case "computer":
      return { kind, result: await executeComputer(hub, profile, input.action, lifetime) };
    case "messaging":
      return { kind, result: await executeMessaging(hub, profile, input.action, lifetime) };
    case "channelChat":
      return { kind, result: await executeChannelChat(hub, profile, input.action) };
    case "teammate":
      return { kind, result: await executeTeammate(hub, profile, input.action) };
    case "routine":
      return { kind, result: await executeRoutine(hub, profile, input.action) };
    case "hook":
      return { kind, result: await executeHook(hub, profile, input.action) };
    case "room":
      return { kind, result: await executeRoom(hub, profile, input.action) };
    case "roomCopy":
      return { kind, result: await executeRoomCopy(hub, profile, input.action) };
    case "board":
      return { kind, result: await executeBoard(hub, profile, input.action) };
    case "appSource":
      return { kind, result: await executeAppSource(hub, profile, input.action) };
    case "appAsk":
      return { kind, result: await executeAppAsk(hub, profile, input.action) };
    case "sentMail":
      return { kind, result: await executeSentMail(hub, profile, input.action) };
    case "mail":
      return { kind, result: await executeMail(hub, profile, input.action) };
    case "meeting":
      return { kind, result: await executeMeeting(hub, profile, input.action) };
    case "health":
      return { kind, result: await executeHealth(hub, profile, input.action) };
    case "wake":
      return { kind, result: await executeWake(hub, profile, input.action) };
    case "template":
      return { kind, result: await executeTemplate(hub, profile, input.action) };
    case "memory":
      return { kind, result: await executeMemory(hub, profile, input.action) };
    case "tool":
      return { kind, result: await executeTool(hub, profile, input.action) };
    case "plugin":
      return { kind, result: await executePlugin(hub, profile, input.action) };
    case "skill":
      return { kind, result: await executeSkill(hub, profile, input.action) };
    case "knowledge":
      if (profile !== "default") throw new ORPCError("FORBIDDEN");
      return { kind, revision: await applyKnowledge(hub, input.value, signal) };
    case "capabilities": {
      if (profile !== "default") throw new ORPCError("FORBIDDEN");
      const found = await novogentPlugin.readCapabilities(hub.api);
      return {
        kind,
        result: found
          ? { plugin: { version: found.version }, modules: found.modules }
          : { plugin: null, modules: [] },
      };
    }
  }
}
