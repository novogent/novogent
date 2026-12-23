import { eventIterator, ORPCError } from "@orpc/server";

import { followMaking } from "../bot-making";
import { signedInProcedure } from "../index";
import {
  createWorkspaceSchema,
  openWorkspaceSchema,
  workspaceStepSchema,
  workspaceLinkSchema,
  workspaceListSchema,
  workspaceMakeEventSchema,
} from "../schemas/workspaces";

export const workspacesRouter = {
  list: signedInProcedure
    .output(workspaceListSchema)
    .handler(({ context }) =>
      context.session.user.superadmin && !context.bot ? (context.workspaces?.list() ?? null) : null,
    ),

  /** Creates a workspace step by step; it is created to the end when the person leaves. */
  create: signedInProcedure
    .input(createWorkspaceSchema)
    .output(eventIterator(workspaceMakeEventSchema))
    .handler(async ({ context, input, signal }) => {
      const { workspaces } = context;
      if (!context.session.user.superadmin || context.bot || !workspaces)
        throw new ORPCError("FORBIDDEN");
      return followMaking(
        workspaceStepSchema.options,
        (at) => workspaces.create(input.name, at),
        signal,
      );
    }),

  open: signedInProcedure
    .input(openWorkspaceSchema)
    .output(workspaceLinkSchema)
    .handler(async ({ context, input }) => {
      if (!context.session.user.superadmin || context.bot || !context.workspaces)
        throw new ORPCError("FORBIDDEN");
      const url = await context.workspaces.open(input.id);
      if (!url) throw new ORPCError("NOT_FOUND");
      return { url };
    }),
};
