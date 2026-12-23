import { NOVOGENT_VERSION } from "@novogent/api/version";
import { type AppFit, takesCodeFrom } from "@novogent/core/app-fit";
import Constants from "expo-constants";
import * as Updates from "expo-updates";

import { UpdateAddress } from "@/modules/update-address";

/** What a person whose app is too old has to do: open it again, or install a new build. */
export type Way = "reopen" | "install";

/** False in a build without a certificate. `Updates.isEnabled` is also false before the first address. */
const takesCode = !__DEV__ && Constants.expoConfig?.updates?.enabled === true;

/** Whether the address changed since the app started, which the library sees only at the next start. */
let moved = false;

/**
 * Follows the code of the server at `origin`. The library looks for newer code at each start and
 * runs it from the next one on, so this only settles the address, and hurries when the server no
 * longer accepts this app. Restarts the app itself where it can.
 */
export async function followCode(
  origin: string,
  server: { version?: unknown },
  fit: AppFit,
): Promise<Way> {
  if (!takesCode) return "install";
  if (Updates.isEnabled && !moved) UpdateAddress.settle();
  const address = `${origin}/phone/code`;
  const source = UpdateAddress.get();
  if (source !== address) {
    if (!takesCodeFrom(NOVOGENT_VERSION, server, source !== null)) return "install";
    UpdateAddress.set(address);
    moved = true;
  }
  if (moved) return "reopen";
  if (fit !== "appTooOld" || !Updates.isEnabled) return "install";
  try {
    const { isAvailable } = await Updates.checkForUpdateAsync();
    if (!isAvailable) return "install";
    await Updates.fetchUpdateAsync();
    await Updates.reloadAsync();
    return "reopen";
  } catch {
    // Code that is not the publisher's, or a server that went away: the app stays as it is.
    return "install";
  }
}
