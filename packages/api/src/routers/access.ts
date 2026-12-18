import { hasAccount } from "@novogent/auth/access";

import { publicProcedure } from "../index";
import { accessStatusSchema } from "../schemas/access";

export const accessRouter = {
  /**
   * Which sign-up the installation accepts now, whether the owner's needs the installation's
   * owner code, and whether the caller is the superadmin.
   */
  status: publicProcedure.output(accessStatusSchema).handler(async ({ context }) => {
    const owner = !(await hasAccount(context.db));
    return {
      signUp: owner ? ("owner" as const) : ("invitation" as const),
      ownerCode: owner && context.ownerCodeRequired === true,
      superadmin: context.session?.user.superadmin === true,
    };
  }),
};
