import type { HermesHub } from "@novogent/hermes";
import { z } from "zod";

import { accountActions } from "./account-actions";
import { engineActions } from "./engine-actions";
import { ModelRefusal, modelRefusal, type ModelScope } from "./model-command";

const actions = { ...accountActions, ...engineActions };
const { overview, ...others } = actions;
export const modelAction = z.discriminatedUnion("op", [
  overview.request,
  ...Object.values(others).map((action) => action.request),
]);
export type ModelAction = z.infer<typeof modelAction>;
export const modelAnswer = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("refused"), code: modelRefusal }),
  ...Object.values(actions).map((action) => action.reply),
]);

export async function executeModel(
  hub: HermesHub,
  command: ModelAction,
  scope: ModelScope,
): Promise<z.output<typeof modelAnswer>> {
  try {
    return await actions[command.op].execute(hub, command.input, scope);
  } catch (error) {
    if (error instanceof ModelRefusal) return { op: "refused", code: error.code };
    throw error;
  }
}
