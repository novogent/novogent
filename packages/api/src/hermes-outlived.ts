import { hermesStatus, type HermesHub } from "@novogent/hermes";

// Hermes's update replaces its files and restarts its gateway. A gateway it could not restart goes on
// with the old code while every process started since runs the new one, and the two refuse each
// other. Hermes leaves that restart to its clients, so the server looks after an update and
// restarts such a gateway once no Bot works.

const FIRST_LOOK_MS = 2 * 60_000;
const LOOK_MS = 60 * 60_000;
/** While an old gateway runs; also what an update that is still at work gets to restart it itself. */
const AGAIN_MS = 5 * 60_000;

const since = new WeakMap<HermesHub, number>();

/** When the gateway was first seen running older code than the installed Hermes; null when it is not. */
export const outlivedSince = (hub: HermesHub): number | null => since.get(hub) ?? null;

/** One look: an old gateway seen before is restarted, unless Hermes finds a Bot at work. */
export async function lookForOldGateway(
  hub: HermesHub,
  log: (line: string) => void,
): Promise<boolean> {
  const old = await hermesStatus.gatewayIsOld(hub.install);
  if (old === false) since.delete(hub);
  if (old !== true) return since.has(hub);
  if (!since.has(hub)) {
    since.set(hub, Date.now());
    log("Hermes was updated, but its older gateway still runs");
    return true;
  }
  if (!(await hermesStatus.renewGateway(hub))) return true;
  since.delete(hub);
  log("restarted the older Hermes gateway");
  return false;
}

/** Looks after the gateway while the server runs; returns the stop. */
export function followOldGateway(
  hermes: () => Promise<HermesHub>,
  log: (line: string) => void,
): () => void {
  let timer: NodeJS.Timeout | undefined;
  let stopped = false;
  const plan = (ms: number) => {
    if (stopped) return;
    timer = setTimeout(() => void look(), ms);
    timer.unref();
  };
  const look = async () => {
    const old = await hermes()
      .then((hub) => lookForOldGateway(hub, log))
      .catch((error: unknown) => {
        log(`older Hermes gateway: ${String(error)}`);
        return false;
      });
    plan(old ? AGAIN_MS : LOOK_MS);
  };
  plan(FIRST_LOOK_MS);
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
