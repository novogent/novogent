import { accessChanged, AccessConflict, AccessTargetNotFound } from "@novogent/auth/bot-access";
import { NO_PERMISSIONS, readPermissions, writePermissionsIn } from "@novogent/auth/people";
import type { Database } from "@novogent/db";
import { user } from "@novogent/db/schema/auth";
import { asc } from "drizzle-orm";
import { z } from "zod";

import { AccountUnchanged, writeAccountOpenIn } from "../company/account";
import { organizationDesk } from "../company/organization";
import { LastOwner, OwnerNotFound } from "../company/owner";
import { signedInOwnerProcedure, superadminProcedure } from "../index";
import {
  companyPersonSchema,
  setOpenInputSchema,
  setPermissionsInputSchema,
  type CompanyPerson,
} from "../schemas/people";
import { isPicture } from "../schemas/picture";

// The people of the company, as its owners manage them (ADR-023, ADR-029): what each may do beside
// their Bots, and whether their account is open. Roles are `transfer.setOwner`, Bots `botAccess`.

async function everyone(db: Database): Promise<CompanyPerson[]> {
  const [rows, given] = await Promise.all([
    db.select().from(user).orderBy(asc(user.createdAt)),
    readPermissions(db),
  ]);
  return rows.map(({ id, name, email, image, superadmin, createdAt, closedAt }) => ({
    id,
    name,
    email,
    picture: image !== null && isPicture(image) ? image : null,
    superadmin: superadmin === true,
    permissions: given.get(id) ?? NO_PERMISSIONS,
    joinedAt: createdAt,
    closedAt,
  }));
}

export const peopleRouter = {
  /** Everyone with an account, closed ones included, by when they joined. */
  list: superadminProcedure
    .output(z.array(companyPersonSchema))
    .handler(({ context }) => everyone(context.db)),

  /** Sets exactly what a person may do in the company beside their Bots. */
  setPermissions: signedInOwnerProcedure
    .input(setPermissionsInputSchema)
    .output(z.array(companyPersonSchema))
    .errors({ NOT_FOUND: {}, CONFLICT: { status: 409 } })
    .handler(async ({ context, input: { userId, permissions, expected }, errors }) => {
      const wrote = await context.db
        .transaction(
          (tx) => writePermissionsIn(tx, context.actor, userId, permissions, { expected }),
          { behavior: "immediate" },
        )
        .catch((error: unknown) => {
          if (error instanceof AccessTargetNotFound) throw errors.NOT_FOUND();
          if (error instanceof AccessConflict) throw errors.CONFLICT();
          throw error;
        });
      if (wrote) accessChanged(context.db);
      return everyone(context.db);
    }),

  /**
   * Closes a person's account or opens it again. A closed one is signed out everywhere, signs in
   * nowhere, and its routines and cards stop; its conversations and access stay for the day it is
   * opened again. Nobody closes their own.
   */
  setOpen: signedInOwnerProcedure
    .input(setOpenInputSchema)
    .output(z.array(companyPersonSchema))
    .errors({
      NOT_FOUND: {},
      UNCHANGED: { status: 409 },
      LAST_OWNER: { status: 409 },
      OWN_ACCOUNT: { status: 409 },
    })
    .handler(async ({ context, input: { userId, open }, errors }) => {
      if (userId === context.person.id) throw errors.OWN_ACCOUNT();
      await context.db
        .transaction((tx) => writeAccountOpenIn(tx, context.actor, userId, open), {
          behavior: "immediate",
        })
        .catch((error: unknown) => {
          if (error instanceof OwnerNotFound) throw errors.NOT_FOUND();
          if (error instanceof AccountUnchanged) throw errors.UNCHANGED();
          if (error instanceof LastOwner) throw errors.LAST_OWNER();
          throw error;
        });
      accessChanged(context.db);
      organizationDesk(context).changedElsewhere();
      return everyone(context.db);
    }),
};
