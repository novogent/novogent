import { terminalBackends } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";

import type { Context } from "../context";
import { runComputerAction } from "./ability-dispatch";
import { BindingError } from "./bindings";
import { CONTAINED } from "./computer-actions";
import type { CompanySource, selectedHome } from "./installations";
import { onlyOwnComputer, OWN_PLACES } from "./work-place";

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
 * The container a Bot made by somebody who is no owner works in: the first Hermes has ready, in the
 * order it prefers them, on the workspace's own computer. Without one the Bot is not made, because
 * its commands would run on the server with everything the server can reach.
 */
export async function containedPlace(
  source: Pick<CompanySource, "db">,
  target: Awaited<ReturnType<typeof selectedHome>>,
): Promise<string> {
  if (target.kind === "remote")
    throw new ORPCError("FORBIDDEN", {
      message: "Only an owner makes a Bot on another computer.",
    });
  const { backends } = await terminalBackends.listBackends(target.hub.api, "default");
  const ownOnly = await onlyOwnComputer(source.db);
  const ready = backends.find(
    ({ name, status }) =>
      status === "ready" && CONTAINED.has(name) && (!ownOnly || OWN_PLACES.has(name)),
  );
  if (!ready)
    throw new ORPCError("NO_CONTAINER", {
      status: 409,
      message:
        "A Bot this person makes works in a container, and none is ready on the server. An owner sets one up on a Bot's Computer page, or makes the Bot.",
    });
  return ready.name;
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
