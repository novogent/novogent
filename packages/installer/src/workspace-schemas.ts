import { z } from "zod";

/** Only generated workspace IDs become directory names and loopback hosts. */
export const workspaceIdSchema = z.string().regex(/^ws-[0-9a-f]{32}$/);
export const createWorkspaceSchema = z.object({ name: z.string().trim().min(1).max(80) });
