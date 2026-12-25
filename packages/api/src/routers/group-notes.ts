import { z } from "zod";

import { readGroupNotes, writeGroupNotes } from "../company/group-notes";
import { protectedProcedure } from "../index";
import { groupLive } from "../live/group-live";
import { groupIdSchema, groupNotesSchema } from "../schemas/groups";

const notesInput = z.object({ groupId: groupIdSchema });
const written = notesInput.extend({ version: z.string().min(1).max(64) });

/** The notes of a group (`groups.notes`), which its people and its Bots keep together. */
export const groupNotes = {
  notes: protectedProcedure
    .input(notesInput)
    .output(groupNotesSchema)
    .handler(async ({ context, input }) =>
      readGroupNotes({ db: context.db, hub: await context.hermes() }, input.groupId),
    ),

  /** Replaces the text; `version` is the one it was written on, and a newer one is a CONFLICT. */
  saveNotes: protectedProcedure
    .input(written.extend({ text: z.string().max(8192) }))
    .output(groupNotesSchema)
    .handler(async ({ context, input: { groupId, text, version } }) => {
      const hub = await context.hermes();
      await writeGroupNotes({ db: context.db, hub, actor: context.actor }, groupId, {
        text,
        version,
      });
      void groupLive(hub, groupId, context).refresh();
      return readGroupNotes({ db: context.db, hub }, groupId);
    }),

  /** Puts back the text before the last change; undoing that puts the change back. */
  undoNotes: protectedProcedure
    .input(written)
    .output(groupNotesSchema)
    .handler(async ({ context, input: { groupId, version } }) => {
      const hub = await context.hermes();
      await writeGroupNotes({ db: context.db, hub, actor: context.actor }, groupId, {
        text: null,
        version,
      });
      void groupLive(hub, groupId, context).refresh();
      return readGroupNotes({ db: context.db, hub }, groupId);
    }),
};
