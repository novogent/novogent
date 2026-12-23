import { hasAccount } from "@novogent/auth/access";

import { publicProcedure } from "../index";
import { accessStatusSchema } from "../schemas/access";
import { NOVOGENT_VERSION, OLDEST_APP } from "../version";

export const accessRouter = {
  /**
   * Which sign-up the installation accepts now, whether the owner's needs the installation's
   * owner code, whether the caller is the superadmin, and which versions fit this server.
   */
  status: publicProcedure.output(accessStatusSchema).handler(async ({ context }) => {
    const owner = !(await hasAccount(context.db));
    return {
      signUp: owner ? ("owner" as const) : ("invitation" as const),
      ownerCode: owner && context.ownerCodeRequired === true,
      superadmin: context.session?.user.superadmin === true,
      version: NOVOGENT_VERSION,
      oldestApp: OLDEST_APP,
    };
  }),
};
