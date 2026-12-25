import { profileName } from "./identity";
import type { CompanySource } from "./installations";
import { pickModel, type PickerAction } from "./model-picker";

/** Runs a model picker's action on the computer the Bot lives on. */
export async function pickOnHome(
  context: CompanySource,
  botId: string,
  action: PickerAction,
  signal?: AbortSignal,
) {
  const remote = await context.installations?.remoteBinding(botId, context.candidate);
  if (remote) {
    const result = await remote.home.picker(remote.bot, action, signal);
    await remote.verify();
    return result;
  }
  const hub = await context.hermes(botId);
  return pickModel(hub, profileName(hub, botId), action);
}
