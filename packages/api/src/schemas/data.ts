import { z } from "zod";

import { botIdSchema } from "./bots.ts";
import { datasetValuesSchema } from "./company.ts";

// The data the company relies on: where it lives, who keeps it and how old it may get.

export type { DatasetValues } from "./company.ts";

export const datasetIdSchema = z.string().regex(/^data-[a-f0-9]{8,32}$/, "A dataset's id");

export const datasetViewSchema = datasetValuesSchema.omit({ archived: true }).extend({
  id: datasetIdSchema,
  /** When it was last as its source has it: its newest change, or a Bot's word that nothing changed. */
  freshAt: z.number(),
  /** Older than it may get. */
  stale: z.boolean(),
  /** False when the file or the app it names holds nothing. */
  found: z.boolean(),
  /** A Bot has a card to bring it up to date or to work through what changed. */
  asked: z.boolean(),
  /** The caller may change it or take it off the list. */
  canEdit: z.boolean(),
});
export type DatasetView = z.infer<typeof datasetViewSchema>;
export const datasetsSchema = z.array(datasetViewSchema);

const fields = datasetValuesSchema.shape;
export const saveDatasetInputSchema = z
  .object({
    /** The one to change; a new one without it. */
    id: datasetIdSchema.optional(),
    title: fields.title,
    about: fields.about,
    file: fields.file.default(null),
    app: fields.app.default(null),
    source: fields.source,
    keeper: botIdSchema,
    validHours: fields.validHours.default(null),
    wakes: z.boolean().default(false),
  })
  .refine(({ file, app }) => file === null || app === null, {
    path: ["app"],
    message: "It lives in a file or in an app, not in both",
  })
  .refine(({ file, app, wakes }) => !wakes || file !== null || app !== null, {
    path: ["wakes"],
    message: "Only a file, a folder or an app shows when it changes",
  });
export type SaveDatasetInput = z.infer<typeof saveDatasetInputSchema>;

export const datasetRefSchema = z.object({ id: datasetIdSchema });
