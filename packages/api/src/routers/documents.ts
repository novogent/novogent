import { documents } from "@novogent/hermes";
import { findOffice } from "@novogent/installer/documents";
import { ORPCError } from "@orpc/server";

import { drawPdf } from "../documents/office";
import { exportWord, fileNameOf } from "../documents/save";
import { documentsState, setUpDocuments } from "../documents/setup";
import { protectedProcedure, superadminProcedure } from "../index";
import { documentsStateSchema, saveDocumentSchema, savedDocumentSchema } from "../schemas/documents";

const TYPES = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pdf: "application/pdf",
};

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
        if (error instanceof documents.ReportRefused) throw errors.NOT_WRITTEN({ cause: error });
        if (!(await documentsState(context)).word) throw errors.NOT_SET_UP({ cause: error });
        throw error;
      });
      const written = input.format === "docx" ? bytes : await drawPdf(program ?? "", bytes, "docx");
      if (!written) throw errors.NOT_WRITTEN();
      const file = new File([written], `${fileNameOf(input.name)}.${input.format}`, {
        type: TYPES[input.format],
      });
      return { file, leftOut };
    }),
};
