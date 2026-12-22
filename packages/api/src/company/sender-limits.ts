import { runMessagingAction } from "./ability-dispatch";
import { rosterReaders, type CompanySource, type RosterReader } from "./installations";

const RETRY_MS = 60_000;
const RETRY_MAX_MS = 3_600_000;

/**
 * Limits the Hermes commands of the people a Bot's messaging apps let in. A running gateway compares
 * its config every 30 seconds and starts a changed platform again, so this needs no restart.
 */
export async function limitSendersOf(source: CompanySource, botId: string): Promise<void> {
  await runMessagingAction(source, botId, { op: "limitSenders" });
}

/** Limits every Bot of one computer; what stopped it, if anything did. */
async function limitHome(source: CompanySource, home: RosterReader): Promise<unknown> {
  let failure: unknown = null;
  try {
    for (const { botId } of (await home.read()).bots)
      await limitSendersOf(source, botId).catch((error: unknown) => (failure ??= error));
  } catch (error) {
    failure = error;
  }
  return failure;
}

/**
 * Limits the senders of every Bot whose messaging was on before Novogent knew the limits, once per
 * computer while the server runs and without holding its start up. A computer that is away is tried
 * again when one connects, and with growing pauses in between. Returns what stops it.
 */
export function limitEverySender(
  source: CompanySource,
  log: (line: string) => void,
  retryMs = RETRY_MS,
): () => void {
  const done = new Set<string>();
  const logged = new Set<string>();
  let timer: NodeJS.Timeout | undefined;
  let pause = retryMs;
  let running = false;
  let again = false;
  let stopped = false;

  async function pass(): Promise<boolean> {
    let complete = true;
    for (const home of await rosterReaders(source)) {
      const key = home.primary ? "primary" : (home.id ?? "");
      if (stopped || done.has(key)) continue;
      const failure = await limitHome(source, home);
      if (!failure) {
        done.add(key);
        continue;
      }
      complete = false;
      if (logged.has(key) || stopped) continue;
      logged.add(key);
      log(
        `messaging: commands on ${home.label ?? "this computer"} not limited (${String(failure)})`,
      );
    }
    return complete;
  }

  async function run() {
    if (stopped) return;
    if (running) {
      again = true;
      return;
    }
    running = true;
    clearTimeout(timer);
    let complete = false;
    do {
      again = false;
      complete = await pass().catch(() => false);
    } while (again && !stopped);
    running = false;
    if (complete || stopped) return;
    timer = setTimeout(() => void run(), pause);
    timer.unref();
    pause = Math.min(pause * 2, RETRY_MAX_MS);
  }

  const unfollow = source.installations?.followConnections(() => void run());
  void run();
  return () => {
    stopped = true;
    clearTimeout(timer);
    unfollow?.();
  };
}
