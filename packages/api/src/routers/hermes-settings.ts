import { hermesSettings } from "@novogent/hermes";
import type { Context } from "../context";
import type { Actor } from "@novogent/db/audit";
import { ORPCError } from "@orpc/server";
import { BindingError } from "../company/bindings";
import { applySetting, type SettingAction } from "../company/setting-actions";

import { recordSettingChange } from "../company/audit";
import { profileName } from "../company/identity";
import { superadminProcedure } from "../index";
import {
  settingSetInputSchema,
  settingSetResultSchema,
  settingsListInputSchema,
  settingsListSchema,
  settingValueSchema,
} from "../schemas/hermes-settings";
import { channelRuleOf, channelRulesInputSchema, type ChannelRule } from "../schemas/messaging";
import { fromHermes } from "./memory";
import { changePlatform } from "./messaging";

async function run(context: Context, botId: string, action: SettingAction, signal?: AbortSignal) {
  const remote = await context.installations?.remoteBinding(botId);
  if (remote) {
    const result = await remote.home.settings(remote.bot, action, signal);
    await remote.verify();
    return result;
  }
  return fromHermes(context, (hub) => applySetting(hub, profileName(hub, botId), action), botId);
}

/** Takes back a rule of a messaging platform, which the change log keeps beside Hermes's settings. */
async function undoChannelRule(
  context: Context & { actor: Actor },
  { botId, key, value }: { botId: string; key: string; value: unknown },
  { platform, rule }: { platform: string; rule: ChannelRule },
  undoes: string,
  signal?: AbortSignal,
) {
  const rules = channelRulesInputSchema.safeParse({ [rule]: value });
  // What stood in the server's own files before the change was never read.
  if (!rules.success)
    throw new hermesSettings.SettingRefused("The stored value cannot be restored.");
  const { result, rulesChanged } = await changePlatform(
    context,
    { botId, platform, values: {}, clear: [], rules: rules.data },
    undoes,
    signal,
  ).catch((error: unknown) => {
    if (error instanceof ORPCError && error.code === "BAD_REQUEST")
      throw new hermesSettings.SettingRefused(error.message);
    throw error;
  });
  if (!result.ok) throw new hermesSettings.SettingRefused(result.message);
  // Somebody set it back in Hermes itself.
  if (!rulesChanged) throw new hermesSettings.SettingRefused("The rule already says so.");
  return { key, before: null, after: value, changed: true, applies: "now" as const };
}

export async function changeHermesSetting(
  context: Context,
  actor: Actor,
  setting: { botId: string; key: string; value: unknown; repaired?: boolean },
  undoes: string | null = null,
  signal?: AbortSignal,
) {
  const channel = undoes === null ? null : channelRuleOf(setting.key);
  if (channel && undoes)
    return undoChannelRule({ ...context, actor }, setting, channel, undoes, signal);
  const value = settingValueSchema.safeParse(setting.value);
  if (!value.success)
    throw new hermesSettings.SettingRefused("The stored value cannot be restored.");
  const result = await run(
    context,
    setting.botId,
    // Whatever is not a signed-in person is held to a Bot's settings.
    {
      op: "set",
      actor: actor.kind === "person" ? "person" : "bot",
      key: setting.key,
      value: value.data,
      ...(setting.repaired && undoes ? { restores: true as const } : {}),
    },
    signal,
  );
  if (result.op === "refused") throw new hermesSettings.SettingRefused(result.reason);
  if (result.op !== "set") throw new BindingError("mismatch");
  await recordSettingChange(context.db, actor, setting.botId, result.change, undoes);
  return result.change;
}

export const hermesSettingsRouter = {
  /**
   * The sections of a Bot's Hermes config with how many settings each holds, and with `within`
   * the settings inside it, with `keys` exactly those, with `search` those whose key or description
   * holds the words: Hermes's type, words and default, the Bot's value, and why `set` refuses one.
   */
  list: superadminProcedure
    .input(settingsListInputSchema)
    .output(settingsListSchema)
    .handler(async ({ context, input, signal }) => {
      const { botId, ...wanted } = input;
      const result = await run(
        context,
        botId,
        { op: "list", actor: context.actor.kind, ...wanted },
        signal,
      );
      if (result.op !== "list") throw new BindingError("mismatch");
      return result.list;
    }),

  /**
   * Sets one setting of a Bot's Hermes config to a value of the type Hermes's schema names, and
   * records the change in the change log with the value before it. Says when the change applies.
   * A Bot sets only what `BOT_SETTINGS` lists, and an undo it asks for is held to the same list.
   */
  set: superadminProcedure
    .input(settingSetInputSchema)
    .output(settingSetResultSchema)
    .errors({ SETTING_REFUSED: { status: 422 } })
    .handler(async ({ context, input, errors, signal }) => {
      try {
        return await changeHermesSetting(context, context.actor, input, null, signal);
      } catch (error) {
        if (error instanceof hermesSettings.SettingRefused)
          throw errors.SETTING_REFUSED({ message: error.reason });
        throw error;
      }
    }),
};
