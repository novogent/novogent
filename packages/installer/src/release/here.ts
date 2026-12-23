import { hermesVersion } from "../detect/hermes";
import { sharedCompanions } from "../impact";
import { layoutOf, serviceHome } from "../layout";
import { readInstallation } from "../state";
import { servicesFor } from "../steps/service";
import type { UpdateWay } from "./plan";

/**
 * How the server at `home` gets new versions. `workspace` is one of several on an installation,
 * whose first workspace looks after updates for all of them.
 */
export function updateWay(home: string | undefined): UpdateWay | "workspace" {
  if (!home) return "development";
  if (serviceHome(home) !== home) return "workspace";
  const state = readInstallation(layoutOf(home));
  if (!state) return "container";
  if (state.maintainer === "app") return "app";
  return servicesFor(state.service) ? "here" : "noService";
}

/** The installed Hermes's version, null when it does not say, and whether others share it. */
export async function readHermes(
  home: string,
): Promise<{ version: string | null; shared: boolean }> {
  const state = readInstallation(layoutOf(home));
  if (!state) return { version: null, shared: false };
  return {
    version: (await hermesVersion(state.hermes)) ?? state.hermes.version,
    shared: sharedCompanions(home).length > 0,
  };
}
