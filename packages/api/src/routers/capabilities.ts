import { z } from "zod";
import { installationChoiceSchema } from "../schemas/enrollment";
import { readCapabilities } from "../company/ability-dispatch";

import { protectedProcedure } from "../index";
import { capabilitiesSchema } from "../schemas/capabilities";

export const capabilitiesRouter = {
  /** Read the selected installation's plugin, including an explicit missing plugin. */
  read: protectedProcedure
    .input(z.object({ home: installationChoiceSchema }))
    .output(capabilitiesSchema)
    .handler(({ context, input, signal }) => readCapabilities(context, input.home, signal)),
};
