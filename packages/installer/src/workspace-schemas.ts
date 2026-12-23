import { z } from "zod";

/** Only generated workspace IDs become directory names and loopback hosts. */
export const workspaceIdSchema = z.string().regex(/^ws-[0-9a-f]{32}$/);
/** What creating a workspace takes, in its order: its Hermes home, Novogent's plugin, its server. */
export const workspaceStepSchema = z.enum(["hermes", "plugin", "start"]);
export type WorkspaceStep = z.infer<typeof workspaceStepSchema>;
export const createWorkspaceSchema = z.object({ name: z.string().trim().min(1).max(80) });
