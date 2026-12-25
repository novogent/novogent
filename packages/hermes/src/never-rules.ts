import { z } from "zod";

import type { HermesHub } from "./hub";

const triedSchema = z.object({ refused: z.boolean(), rule: z.string().nullable() });

/** Asks the plugin's own check whether a rule the company set refuses this Bot's call. */
export function tryCall(
  hub: HermesHub,
  call: { bot: string; tool: string; args: Record<string, string> },
): Promise<z.infer<typeof triedSchema>> {
  return hub.api.request("POST", "/api/plugins/novogent/never/try", {
    body: call,
    schema: triedSchema,
  });
}
