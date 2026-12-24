import { z } from "zod";

import type { HermesHub } from "./hub";

const workSchema = z.object({ count: z.number().int().nonnegative() });

/**
 * Whether a Bot of this Hermes works now: a turn, a routine, a helper or a background command that
 * ends in a turn. The gateway answers live. `gateway_busy` of `/api/status` is a count saved when
 * a turn starts or ends, so a routine that ends after it reads as work until the next turn.
 */
export async function isWorking(hub: HermesHub): Promise<boolean> {
  const { count } = await hub.api.request("GET", "/api/hermes/update/active-work", {
    schema: workSchema,
  });
  return count > 0;
}
