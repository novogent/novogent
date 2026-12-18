import {
  AccessError,
  changeAccess,
  loginWithLink,
  readAccess,
  restartLater,
} from "@novogent/installer/access";
import { eventIterator } from "@orpc/server";

import { superadminProcedure } from "../index";
import {
  accessChangeEventSchema,
  accessChoiceSchema,
  remoteAccessSchema,
  type AccessChangeEvent,
  type AccessChoice,
  type AccessProblem,
  type RemoteAccess,
} from "../schemas/remote-access";

const STARTED_AT = new Date();
// The restart waits this long after the change ends, so its last event reaches the person first.
const RESTART_DELAY_MS = 1_000;

/** One change at a time: each rewrites the server's settings and the tunnel's service. */
let changing = false;

/** Says why a change failed in the person's words; the server's log keeps the tool's own. */
function problemOf(error: unknown): AccessProblem {
  // @allow-console
  console.error("Changing remote access failed:", error instanceof Error ? error.message : error);
  return error instanceof AccessError ? error.problem : "failed";
}

/**
 * Runs a change and yields what it reports, ending with `done` or `failed`. A person who leaves
 * stops it before anything is saved; once saved, the server restarts with it either way.
 */
async function* changeEvents(
  home: string | undefined,
  choice: AccessChoice,
  signal: AbortSignal | undefined,
): AsyncGenerator<AccessChangeEvent> {
  if (!home || changing) {
    yield { type: "failed", problem: home ? "busy" : "notInstalled" };
    return;
  }
  changing = true;

  const queue: AccessChangeEvent[] = [];
  let ended = false;
  let wake: (() => void) | null = null;
  const tell = (event: AccessChangeEvent) => {
    queue.push(event);
    wake?.();
  };
  const onAbort = () => wake?.();
  signal?.addEventListener("abort", onAbort);

  void changeAccess(
    home,
    choice,
    {
      step: (step, work) => {
        tell({ type: "step", step });
        return work();
      },
      signIn: (bin) => {
        tell({ type: "step", step: "signIn" });
        return loginWithLink(bin, (url) => tell({ type: "signIn", url }), signal);
      },
    },
    signal,
  )
    .then(({ plan, addresses, restarts }) => {
      tell({
        type: "done",
        url: plan.url,
        addresses,
        restarts,
        proxy: plan.proxy ?? null,
      });
      if (restarts)
        setTimeout(
          () => void restartLater(home).catch((error: unknown) => problemOf(error)),
          RESTART_DELAY_MS,
        );
    })
    .catch((error: unknown) => tell({ type: "failed", problem: problemOf(error) }))
    .finally(() => {
      changing = false;
      ended = true;
      wake?.();
    });

  try {
    while (!signal?.aborted) {
      const next = queue.shift();
      if (next) {
        yield next;
        continue;
      }
      if (ended) return;
      await new Promise<void>((resolve) => {
        wake = resolve;
      });
      wake = null;
    }
  } finally {
    signal?.removeEventListener("abort", onAbort);
  }
}

export const remoteAccessRouter = {
  /** How people reach this Novogent now, and what this machine has for the other ways. */
  status: superadminProcedure.output(remoteAccessSchema).handler(async ({ context }) => {
    const found = context.installation ? await readAccess(context.installation) : null;
    if (!found) return { installed: false as const, addresses: [...context.trustedOrigins] };
    const others = context.trustedOrigins.filter((origin) => origin !== found.url);
    return {
      installed: true as const,
      kind: found.access.kind,
      url: found.url,
      addresses: [found.url, ...others],
      port: found.port,
      restarts: found.restarts,
      lan: found.lan,
      tailscale: found.tailscale.running
        ? ("ready" as const)
        : found.tailscale.installed
          ? ("stopped" as const)
          : ("missing" as const),
      tailnetName: found.tailscale.running ? found.tailscale.dnsName : null,
      cloudflareSignedIn: found.cloudflareSignedIn,
      startedAt: STARTED_AT,
    } satisfies RemoteAccess;
  }),

  /**
   * Sets up another way of access step by step, as `novogent connect` does, saves it and restarts
   * the server with it. The owner's explicit choice here is the authorization ADR-013 asks for.
   */
  change: superadminProcedure
    .input(accessChoiceSchema)
    .output(eventIterator(accessChangeEventSchema))
    .handler(async function* ({ context, input, signal }) {
      yield* changeEvents(context.installation, input, signal);
    }),
};
