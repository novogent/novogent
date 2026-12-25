import { deliverables, documents, looks } from "@novogent/hermes";
import { findOffice } from "@novogent/installer/documents";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { BindingError } from "../company/bindings";
import { companyBot, profileName } from "../company/identity";
import { lookAt } from "../documents/look";
import { drawPdf } from "../documents/office";
import { exportWord, fileNameOf } from "../documents/save";
import { documentsState, setUpDocuments, stillWritesWord } from "../documents/setup";
import { protectedProcedure, superadminProcedure } from "../index";
import { botIdSchema } from "../schemas/bots";
import {
  documentsStateSchema,
  lookSchema,
  saveDocumentSchema,
  savedDocumentSchema,
} from "../schemas/documents";

const TYPES = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pdf: "application/pdf",
};

const botInput = z.object({ botId: botIdSchema });
const lookingSchema = z.object({ on: z.boolean() });

export const documentsRouter = {
  /** What the server can write and draw, and how a set-up goes. */
  state: protectedProcedure
    .output(documentsStateSchema)
    .handler(({ context }) => documentsState(context)),

  /**
   * Brings what writes Word files and what draws slides and PDF files: a download of several
   * hundred megabytes. It goes on without the page; `state` tells its steps.
   */
  setUp: superadminProcedure.output(documentsStateSchema).handler(({ context }) => {
    setUpDocuments(context);
    return documentsState(context);
  }),

  /**
   * Writes a text the caller can read as a Word or PDF file. `path` names the working-folder file
   * it is from, for the pictures beside it, and needs the right to browse the folder.
   */
  save: protectedProcedure
    .input(saveDocumentSchema)
    .output(savedDocumentSchema)
    .errors({
      NOT_SET_UP: { status: 409 },
      NOT_WRITTEN: { status: 422 },
    })
    .handler(async ({ context, input, errors }) => {
      if (input.path !== undefined && !context.access.allows("files"))
        throw new ORPCError("FORBIDDEN");
      const hub = await context.hermes();
      const program = findOffice(context.installation);
      if (input.format === "pdf" && !program) throw errors.NOT_SET_UP();
      const { bytes, leftOut } = await exportWord(hub.api, input).catch(async (error: unknown) => {
        // Hermes refuses a text the same way where it has nothing that writes Word files.
        if (!(await stillWritesWord(hub))) throw errors.NOT_SET_UP({ cause: error });
        if (error instanceof documents.ReportRefused) throw errors.NOT_WRITTEN({ cause: error });
        throw error;
      });
      const written = input.format === "docx" ? bytes : await drawPdf(program ?? "", bytes, "docx");
      if (!written) throw errors.NOT_WRITTEN();
      const file = new File([written], `${fileNameOf(input.name)}.${input.format}`, {
        type: TYPES[input.format],
      });
      return { file, leftOut };
    }),

  /**
   * Shows the Bot whose turn it is one of its finished files as its reader will see it: what code
   * finds wrong first, then pictures of the pages.
   */
  look: protectedProcedure
    .input(
      z.object({
        /** The file's absolute path. */
        path: z.string().min(1).max(4096),
        /** Shows the pages although code found something on them. */
        anyway: z.boolean().default(false),
      }),
    )
    .output(lookSchema)
    .handler(async ({ context, input }) => {
      const botId = context.bot?.profile;
      if (!botId)
        throw new ORPCError("BAD_REQUEST", { message: "A Bot looks at its own documents." });
      try {
        const hub = await context.hermes(botId);
        return await lookAt(hub, companyBot(hub, botId), context.installation, input);
      } catch (error) {
        if (error instanceof BindingError)
          return {
            looked: false as const,
            reason: "elsewhere" as const,
            next: "You run on another computer than the company's own, where Novogent draws no pages. Use your document tools, and do not claim a check you did not make.",
          };
        if (
          error instanceof deliverables.DeliverableRefused ||
          (error instanceof Error && "code" in error && error.code === "ENOENT")
        )
          throw new ORPCError("NOT_FOUND", {
            message: "No such file in your own folder or Hermes's caches. Name its absolute path.",
          });
        throw error;
      }
    }),

  /** Whether a Bot looks at its finished documents before it hands them over. */
  looking: protectedProcedure
    .input(botInput)
    .output(lookingSchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      return { on: await looks.readLooks(hub.api, profileName(hub, input.botId)) };
    }),

  /** Sets it, from the Bot's next document on. */
  setLooking: protectedProcedure
    .input(botInput.extend(lookingSchema.shape))
    .output(lookingSchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      await looks.saveLooks(hub.api, profileName(hub, input.botId), input.on);
      return { on: input.on };
    }),
};
