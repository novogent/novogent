import { hasAccount } from "@novogent/auth/access";

import { accessOf } from "../access/access";
import { publicProcedure } from "../index";
import { accessStatusSchema } from "../schemas/access";
import { NOVOGENT_VERSION, OLDEST_APP } from "../version";

export const accessRouter = {
  /**
   * Which sign-up the installation accepts now, whether the owner's needs the installation's
   * owner code, what the caller may do in the company, and which versions fit this server.
   */
  status: publicProcedure.output(accessStatusSchema).handler(async ({ context }) => {
    const owner = !(await hasAccount(context.db));
    // A visitor has none, and a Bot asks about the person it acts for.
    const access = await accessOf(context);
    return {
      signUp: owner ? ("owner" as const) : ("invitation" as const),
      ownerCode: owner && context.ownerCodeRequired === true,
      superadmin: access?.owner === true,
      permissions: {
        makeBots: access?.allows("makeBots") === true,
        files: access?.allows("files") === true,
        budget: access?.allows("budget") === true,
        invite: access?.allows("invite") === true,
      },
      version: NOVOGENT_VERSION,
      oldestApp: OLDEST_APP,
      ...(owner && context.dataFolder ? { dataFolder: context.dataFolder } : {}),
    };
  }),
};
