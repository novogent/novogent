import { layoutOf } from "./layout";
import { readInstallation } from "./state";
import { servicesFor } from "./steps/service";

/**
 * The last lines Novogent's server wrote, oldest first, where its user service keeps them (the
 * journal, or the installation's log file); null when `home` holds no installation running the
 * server as a service, as in development or a container, whose output goes where it was started.
 */
export async function serverLog(home: string): Promise<string[] | null> {
  const layout = layoutOf(home);
  const state = readInstallation(layout);
  const services = state ? servicesFor(state.service) : null;
  return services ? services.recent("server", layout) : null;
}
