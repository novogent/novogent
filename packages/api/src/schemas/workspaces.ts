import { createWorkspaceSchema, workspaceIdSchema } from "@novogent/installer/workspace-schemas";
import { z } from "zod";

export { createWorkspaceSchema, workspaceIdSchema };
export const openWorkspaceSchema = z.object({ id: workspaceIdSchema });
export const workspaceSchema = createWorkspaceSchema.extend({
  id: workspaceIdSchema,
  available: z.boolean(),
});
export const workspaceListSchema = z.array(workspaceSchema).nullable();
export const workspaceLinkSchema = z.object({ url: z.url() });
export type Workspace = z.infer<typeof workspaceSchema>;
