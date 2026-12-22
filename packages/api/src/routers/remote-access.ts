import {
  AccessError,
  changeAccess,
  loginWithLink,
  readAccess,
  restartLater,
  serviceHome,
} from "@novogent/installer/access";
import { eventIterator } from "@orpc/server";
import { z } from "zod";

import { onOwnDevice } from "../access/own-device";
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

const [local, lan, cloudflare, cloudflareToken, tailscale, proxy] = accessChoiceSchema.options;
/**
 * A way of access with only its own fields: a card that asks for a token beside a way that takes
 * none would otherwise make that change on whatever the owner typed.
 */
const exactChoice = z.discriminatedUnion("kind", [
  local.strict(),
  lan.strict(),
  cloudflare.strict(),
  cloudflareToken.strict(),
  tailscale.strict(),
  proxy.strict(),
]);

/** Sibling address changes compete for the same hostnames and service restart. */
const changing = new Set<string>();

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
  if (!home || changing.has(serviceHome(home))) {
    yield { type: "failed", problem: home ? "busy" : "notInstalled" };
    return;
  }
  const service = serviceHome(home);
  changing.add(service);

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
      changing.delete(service);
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
      socket: found.socket,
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
   * the server with it. The owner's explicit choice on their own device is the authorization
   * ADR-013 asks for; a Bot only opens the card that takes the tunnel's token from them.
   */
  change: superadminProcedure
    .use(onOwnDevice("/settings/remote-access"))
    .input(exactChoice)
    .output(eventIterator(accessChangeEventSchema))
    .handler(async function* ({ context, input, signal }) {
      yield* changeEvents(context.installation, input, signal);
    }),
};
