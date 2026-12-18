import { z } from "zod";

// What the company's Hermes adds to Novogent through Novogent's own Hermes plugin.

export const capabilitiesSchema = z.object({
  /** Novogent's Hermes plugin on the company's Hermes; null when that Hermes does not run it. */
  plugin: z.object({ version: z.string() }).nullable(),
  /** Ids of the Novogent modules the plugin serves; a client shows a plugin's module only when listed. */
  modules: z.array(z.string()),
});
