import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { signedInOwnerProcedure, superadminProcedure } from "../index";
import { novogentUpdatesSchema } from "../schemas/updates";
import { UpdateRefused } from "../updates/desk";
import { updateDesk } from "../updates/start";

// Novogent's own updates (Settings, Server). A Bot asked by an owner may read them, check, put one
// off and install the release that waits; no input names what to install. Only an owner on their
// own device decides whether security updates install themselves.

async function taken<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (error instanceof UpdateRefused) throw new ORPCError("CONFLICT", { message: error.message });
    throw error;
  }
}

export const updatesRouter = {
  state: superadminProcedure
    .output(novogentUpdatesSchema)
    .handler(({ context }) => updateDesk(context).view()),

  check: superadminProcedure
    .output(novogentUpdatesSchema)
    .handler(({ context }) => taken(updateDesk(context).check())),

  postpone: superadminProcedure
    .output(novogentUpdatesSchema)
    .handler(({ context }) => taken(updateDesk(context).postpone(context.actor))),

  install: superadminProcedure
    .output(novogentUpdatesSchema)
    .handler(({ context }) => taken(updateDesk(context).install(context.actor))),

  setAutomatic: signedInOwnerProcedure
    .input(z.object({ on: z.boolean() }))
    .output(novogentUpdatesSchema)
    .handler(({ context, input }) =>
      taken(updateDesk(context).setAutomatic(context.actor, input.on)),
    ),
};
