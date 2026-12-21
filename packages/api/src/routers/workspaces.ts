import { ORPCError } from "@orpc/server";

import { signedInProcedure } from "../index";
import {
  createWorkspaceSchema,
  openWorkspaceSchema,
  workspaceLinkSchema,
  workspaceListSchema,
  workspaceSchema,
} from "../schemas/workspaces";

export const workspacesRouter = {
  list: signedInProcedure
    .output(workspaceListSchema)
    .handler(({ context }) =>
      context.session.user.superadmin && !context.bot ? (context.workspaces?.list() ?? null) : null,
    ),

  create: signedInProcedure
    .input(createWorkspaceSchema)
    .output(workspaceSchema)
    .handler(async ({ context, input }) => {
      if (!context.session.user.superadmin || context.bot || !context.workspaces)
        throw new ORPCError("FORBIDDEN");
      return context.workspaces.create(input.name);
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
