import {
  createWorkspaceSchema,
  workspaceIdSchema,
  workspaceStepSchema,
} from "@novogent/installer/workspace-schemas";
import { z } from "zod";

export { createWorkspaceSchema, workspaceIdSchema, workspaceStepSchema };
export const openWorkspaceSchema = z.object({ id: workspaceIdSchema });
export const workspaceSchema = createWorkspaceSchema.extend({
  id: workspaceIdSchema,
  available: z.boolean(),
});
/** Creating a workspace as it happens, told as a new Bot's steps are (`botMakeEventSchema`). */
export const workspaceMakeEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("steps"), steps: z.array(workspaceStepSchema).min(1) }),
  z.object({ type: z.literal("step"), step: workspaceStepSchema }),
  z.object({ type: z.literal("made"), saved: workspaceSchema }),
]);
export const workspaceListSchema = z.array(workspaceSchema).nullable();
export const workspaceLinkSchema = z.object({ url: z.url() });
export type WorkspaceStep = z.infer<typeof workspaceStepSchema>;
export type Workspace = z.infer<typeof workspaceSchema>;
