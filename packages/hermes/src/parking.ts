import { execFile } from "node:child_process";
import { rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";

import { z } from "zod";

import { profileHome } from "./budget";
import { unseatMember } from "./groups";
import type { HermesHub } from "./hub";
import { hermesProcessEnv } from "./install";

// A Bot put away without deleting it: Hermes's own `gateway.parked` marker, which `hermes -p <name>
// gateway stop` writes. The shared gateway serves no chat, messaging app or routine of a profile that
// holds it, and keeps everything in the profile's folder.

const PARKED = "gateway.parked";
const STOP_MS = 60_000;
/** Hermes's own command waits up to 30 s for the shared gateway to serve the profile again. */
const START_WAIT_MS = 40_000;
const run = promisify(execFile);

/**
 * Has Hermes serve nothing of the profile any more, running work ended. The marker comes first: when
 * the gateway does not answer now, its next look, within 30 seconds, reads it.
 */
export async function parkProfile(hub: HermesHub, profile: string): Promise<void> {
  const { home, shared } = await profileHome(hub, profile);
  if (shared) throw new Error("The main Bot's profile cannot be parked");
  // A seat left behind would list the Bot in groups; a returning one is seated again when needed.
  await unseatMember(hub, profile);
  await writeFile(join(home, PARKED), "", { mode: 0o600 });
  await run(hub.install.bin, ["-p", profile, "gateway", "stop", "--yes"], {
    env: hermesProcessEnv(hub.install),
    timeout: STOP_MS,
    maxBuffer: 1 << 20,
  }).catch(() => undefined);
  hub.retire(profile);
}

const parked = (path: string) =>
  stat(path).then(
    () => true,
    () => false,
  );

/** Has Hermes serve the profile again. One no gateway answers for now is served at its next start. */
export async function unparkProfile(hub: HermesHub, profile: string): Promise<void> {
  const { home } = await profileHome(hub, profile);
  const marker = join(home, PARKED);
  if (await parked(marker)) {
    // Refused while no shared gateway runs; the command alone would then start one for this profile.
    const asked = await hub.api
      .request("POST", "/api/gateway/start", {
        profile,
        schema: z.object({ ok: z.boolean().nullish() }),
      })
      .then(
        () => true,
        () => false,
      );
    for (const until = Date.now() + START_WAIT_MS; asked && Date.now() < until;) {
      if (!(await parked(marker))) break;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    await rm(marker, { force: true });
  }
  hub.retire(profile);
}
