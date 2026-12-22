import { z } from "zod";

/** A person by account id, with the name to show. */
export const participantSchema = z.object({ id: z.string(), name: z.string() });
export type Participant = z.infer<typeof participantSchema>;
