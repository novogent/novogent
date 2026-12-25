import { z } from "zod";

import { serviceName } from "./accounts";
import type { HermesHub } from "./hub";

// Hermes's API reports no date for the end of a model account's sign-in, so Novogent's plugin reads
// it where Hermes and Claude Code keep one (`hermes-plugin/dashboard/sign_in_ends_routes.py`).

const endsSchema = z.object({ ends: z.record(z.string(), z.number().int().positive()) });
const NAMES: Record<string, string> = { nous: "Nous Portal" };

export interface SignInEnd {
  service: string;
  name: string;
  endsAt: number;
}

/** The services among `services` whose sign-in has a known end. */
export async function readSignInEnds(
  hub: Pick<HermesHub, "api">,
  services: readonly string[],
): Promise<SignInEnd[]> {
  const { ends } = await hub.api.request("POST", "/api/plugins/novogent/sign-in-ends", {
    body: { services },
    schema: endsSchema,
  });
  return Object.entries(ends).map(([service, endsAt]) => ({
    service,
    name: serviceName(service, NAMES[service] ?? service),
    endsAt,
  }));
}
