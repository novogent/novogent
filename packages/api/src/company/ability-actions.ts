import { knowledge, applyKnowledge } from "./knowledge";
import { novogentPlugin, type HermesHub } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { capabilitiesSchema } from "../schemas/capabilities";
import { toolAction, toolResult, executeTool } from "./tool-actions";
import { skillAction, skillResult, executeSkill } from "./skill-actions";

export const abilityRequest = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("tool"), action: toolAction }),
  z.strictObject({ kind: z.literal("skill"), action: skillAction }),
  z.strictObject({ kind: z.literal("capabilities") }),
  z.strictObject({ kind: z.literal("knowledge"), value: knowledge }),
]);
export const abilityReply = z.discriminatedUnion("kind", [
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
): Promise<AbilityReply> {
  const { kind } = input;
  switch (kind) {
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
