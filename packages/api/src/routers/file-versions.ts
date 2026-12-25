import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { onOwnDevice } from "../access/own-device";
import {
  forgetVersions,
  goBackTo,
  readHandedFile,
  readVersion,
  readVersionSpace,
  VersionUnusable,
  writeVersionSpace,
} from "../files/versions";
import { personProcedure, protectedProcedure, superadminProcedure } from "../index";
import {
  handedFileIdSchema,
  handedFileSchema,
  VERSION_SPACES,
  versionSpaceSchema,
} from "../schemas/file-versions";

const file = z.object({ id: handedFileIdSchema });
const version = file.extend({ version: z.uuid() });

/**
 * The versions of a file a Bot handed over in a chat, for the people of that chat. The server copies
 * a version as the reply that hands it over ends, at most ten to a file and for 90 days.
 */
export const fileVersionsRouter = {
  /** The file's versions, newest first, and the files of nearly the same name beside it. */
  read: protectedProcedure
    .input(file)
    .output(handedFileSchema)
    .handler(({ context, input }) => readHandedFile(context, input.id)),

  /** One version's bytes. */
  open: protectedProcedure
    .input(version)
    .output(z.instanceof(File))
    .handler(({ context, input }) => readVersion(context, input.id, input.version)),

  /**
   * Puts an earlier version back in the file's place, as its newest version. `before` is the version
   * it replaced, which the same call goes back to.
   */
  use: protectedProcedure
    .input(version)
    .output(z.object({ before: z.uuid().nullable() }))
    .errors({
      /** The Bot works on another computer, where Novogent writes no file. */
      ELSEWHERE: { status: 409 },
      /** Somebody changed the file since the Bot handed it over. */
      CHANGED: { status: 409 },
      /** The file is not where the Bot left it, or is too large to keep. */
      GONE: { status: 410 },
    })
    .handler(async ({ context, input, errors }) => {
      try {
        return await goBackTo(context, input.id, input.version);
      } catch (error) {
        if (!(error instanceof VersionUnusable)) throw error;
        if (error.reason === "elsewhere") throw errors.ELSEWHERE();
        throw error.reason === "changed" ? errors.CHANGED() : errors.GONE();
      }
    }),

  /** Deletes every kept version of the file, for good. The file stays with its Bot. */
  forget: personProcedure
    .use(onOwnDevice("/files/handed-over"))
    .input(file)
    .output(z.object({ ok: z.literal(true) }))
    .handler(async ({ context, input }) => {
      await forgetVersions(context, input.id);
      return { ok: true as const };
    }),

  /** How much all kept versions take, and may take. */
  space: superadminProcedure
    .output(versionSpaceSchema)
    .handler(({ context }) => readVersionSpace(context.db)),

  setSpace: superadminProcedure
    .input(z.object({ limit: z.number().int() }))
    .output(versionSpaceSchema)
    .handler(({ context, input }) => {
      if (!VERSION_SPACES.some((space) => space === input.limit))
        throw new ORPCError("BAD_REQUEST", { message: "Pick one of the offered sizes." });
      return writeVersionSpace(context.db, context.person.id, input.limit);
    }),
};
