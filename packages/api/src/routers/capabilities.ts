import { novogentPlugin } from "@novogent/hermes";

import { protectedProcedure } from "../index";
import { capabilitiesSchema } from "../schemas/capabilities";

export const capabilitiesRouter = {
  /** The plugin on the company's Hermes and the modules it serves; none when Hermes lacks it. */
  read: protectedProcedure.output(capabilitiesSchema).handler(async ({ context }) => {
    const found = await novogentPlugin.readCapabilities((await context.hermes()).api);
    return found
      ? { plugin: { version: found.version }, modules: found.modules }
      : { plugin: null, modules: [] };
  }),
};
