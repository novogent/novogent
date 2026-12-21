import { messagingAction, messagingResult, executeMessaging } from "./messaging-actions";
import { computerAction, computerResult, executeComputer } from "./computer-actions";

import { speechAction, speechResult, executeSpeech } from "./speech-actions";
import { connectionAction, connectionResult, executeConnection } from "./connection-actions";

import { scanAction, scanResult, executeScan } from "./scan-actions";

import { passwordAction, passwordResult, executePassword } from "./password-actions";
import { knowledge, applyKnowledge } from "./knowledge";
import { novogentPlugin, type HermesHub } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { capabilitiesSchema } from "../schemas/capabilities";
import { toolAction, toolResult, executeTool } from "./tool-actions";
import { skillAction, skillResult, executeSkill } from "./skill-actions";

export const abilityRequest = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("password"), action: passwordAction }),
  z.strictObject({ kind: z.literal("scan"), action: scanAction }),
  z.strictObject({ kind: z.literal("connection"), action: connectionAction }),
  z.strictObject({ kind: z.literal("speech"), action: speechAction }),
  z.strictObject({ kind: z.literal("computer"), action: computerAction }),
  z.strictObject({ kind: z.literal("messaging"), action: messagingAction }),
  z.strictObject({ kind: z.literal("tool"), action: toolAction }),
  z.strictObject({ kind: z.literal("skill"), action: skillAction }),
  z.strictObject({ kind: z.literal("capabilities") }),
  z.strictObject({ kind: z.literal("knowledge"), value: knowledge }),
]);
export const abilityReply = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("password"), result: passwordResult }),
  z.strictObject({ kind: z.literal("scan"), result: scanResult }),
  z.strictObject({ kind: z.literal("connection"), result: connectionResult }),
  z.strictObject({ kind: z.literal("speech"), result: speechResult }),
  z.strictObject({ kind: z.literal("computer"), result: computerResult }),
  z.strictObject({ kind: z.literal("messaging"), result: messagingResult }),
  z.strictObject({ kind: z.literal("tool"), result: toolResult }),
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
    case "speech":
      return { kind, result: await executeSpeech(hub, profile, input.action, lifetime) };
    case "computer":
      return { kind, result: await executeComputer(hub, profile, input.action, lifetime) };
    case "messaging":
      return { kind, result: await executeMessaging(hub, profile, input.action, lifetime) };
    case "tool":
      return { kind, result: await executeTool(hub, profile, input.action) };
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
