import type { Context } from "../context";
import { runComputerAction } from "./ability-dispatch";
import { BindingError } from "./bindings";
import type { CompanySource } from "./installations";

/** The place a Bot's commands were moved to, away from the server itself; null while they run there. */
export async function placeAway(
  source: CompanySource,
  botId: string,
  signal?: AbortSignal,
): Promise<string | null> {
  const result = await runComputerAction(source, botId, { op: "places" }, signal);
  if (result.op !== "places") throw new BindingError("mismatch");
  const active = result.places.places.find((place) => place.active)?.name ?? "local";
  return active === "local" ? null : active;
}

/**
 * The same for the Bot that makes the call, null for a person's own call: what it makes for others
 * reaches no further than its own commands do.
 */
export async function callerPlaceAway(
  source: CompanySource & Pick<Context, "bot">,
  signal?: AbortSignal,
): Promise<string | null> {
  return source.bot ? placeAway(source, source.bot.profile, signal) : null;
}
