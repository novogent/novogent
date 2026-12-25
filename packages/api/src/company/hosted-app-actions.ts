import { hosted, type HermesHub } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import {
  hostedAccountIdSchema,
  hostedAccountNameSchema,
  hostedAccountSchema,
  hostedAppSlugSchema,
  hostedAppsSchema,
  hostedConnectResultSchema,
  hostedOperationSchema,
  hostedRenameResultSchema,
  hostedSignInSchema,
  hostedToolSchema,
} from "../schemas/hosted-apps";

const app = hostedAppSlugSchema;
const accountId = hostedAccountIdSchema;
const operationId = hostedOperationSchema;

export const hostedAppAction = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("list") }),
  z.strictObject({ op: z.literal("accounts") }),
  z.strictObject({ op: z.literal("tools"), app }),
  z.strictObject({
    op: z.literal("connect"),
    app,
    name: hostedAccountNameSchema.optional(),
    accountId: accountId.optional(),
  }),
  z.strictObject({ op: z.literal("status"), app, operationId, accountId: accountId.nullable() }),
  z.strictObject({ op: z.literal("cancel"), app, operationId }),
  z.strictObject({ op: z.literal("rename"), accountId, name: hostedAccountNameSchema }),
  z.strictObject({ op: z.literal("remove"), accountId }),
]);
export type HostedAppAction = z.infer<typeof hostedAppAction>;

export const hostedAppResult = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("list"), value: hostedAppsSchema }),
  z.strictObject({
    op: z.literal("accounts"),
    accounts: z.array(hostedAccountSchema.pick({ id: true, app: true, state: true })).nullable(),
  }),
  z.strictObject({ op: z.literal("tools"), tools: z.array(hostedToolSchema) }),
  z.strictObject({ op: z.literal("connect"), result: hostedConnectResultSchema }),
  z.strictObject({ op: z.literal("status"), result: hostedSignInSchema }),
  z.strictObject({ op: z.literal("cancel") }),
  z.strictObject({ op: z.literal("rename"), result: hostedRenameResultSchema }),
  z.strictObject({ op: z.literal("remove") }),
]);
export type HostedAppResult = z.infer<typeof hostedAppResult>;

export async function executeHostedApp(
  hub: HermesHub,
  profile: string,
  input: HostedAppAction,
): Promise<HostedAppResult> {
  const { op } = input;
  const bot = hub.bot(profile);
  try {
    switch (op) {
      case "list": {
        const value = await hosted.hostedApps(bot);
        return { op, value: value ? { available: true, ...value } : { available: false } };
      }
      case "accounts":
        return { op, accounts: await hosted.hostedAccounts(bot) };
      case "tools":
        return { op, tools: await hosted.hostedTools(bot, input.app) };
      case "connect":
        try {
          const result = await hosted.connectHosted(bot, {
            app: input.app,
            ...(input.name ? { name: input.name } : {}),
            ...(input.accountId ? { accountId: input.accountId } : {}),
          });
          return { op, result };
        } catch (error) {
          return { op, result: { state: "refused", reason: hosted.hostedRefusal(error) } };
        }
      case "status":
        return { op, result: await hosted.hostedSignIn(bot, input) };
      case "cancel":
        await hosted.cancelHosted(bot, input);
        return { op };
      case "rename":
        try {
          await hosted.renameHosted(bot, input.accountId, input.name);
          return { op, result: { refused: null } };
        } catch (error) {
          return { op, result: { refused: hosted.hostedRefusal(error) } };
        }
      case "remove":
        await hosted.removeHosted(bot, input.accountId);
        return { op };
    }
  } catch {
    throw new ORPCError("BAD_GATEWAY");
  }
}
