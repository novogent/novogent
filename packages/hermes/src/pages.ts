import { z } from "zod";

import type { HermesHub } from "./hub";

/** The plugin follows a few redirects, each under Hermes's own time limit. */
const READ_TIMEOUT_MS = 90_000;

/**
 * Whether the text of a public web page contains `text`. Hermes's guard refuses an address inside
 * the network the server is on. Throws when the page cannot be read, so that a page that is down
 * never counts as one without the words.
 */
export async function pageHas(hub: HermesHub, url: string, text: string): Promise<boolean> {
  const { found } = await hub.api.request("POST", "/api/plugins/novogent/pages/has", {
    body: { url, text },
    schema: z.object({ found: z.boolean().nullable() }),
    timeoutMs: READ_TIMEOUT_MS,
  });
  if (found === null) throw new Error("The page could not be read");
  return found;
}
