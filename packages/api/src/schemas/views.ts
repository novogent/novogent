import { z } from "zod";

import { ACTOR_KINDS } from "@novogent/api/schemas/company";

// A view: a page a Bot registered once and every Bot draws a reply's data with, as a fence of its
// own (```view <name>, then the data as JSON). Every client imports these, so they hold zod only.

/** A view's name as a fence names it: lower case words joined by dashes, `ad-results`. */
export const VIEW_NAME_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
export const VIEW_NAME_MAX = 40;
export const VIEW_TITLE_MAX = 60;
export const VIEW_USE_MAX = 200;
/** The longest template, in characters: a page with its own styles and scripts, libraries apart. */
export const VIEW_TEMPLATE_MAX = 256 * 1024;
/** The longest JSON Schema and the most data one reply's view carries, in characters of JSON. */
export const VIEW_SCHEMA_MAX = 16 * 1024;
export const VIEW_DATA_MAX = 64 * 1024;

export const viewNameSchema = z
  .string()
  .min(2)
  .max(VIEW_NAME_MAX)
  .regex(VIEW_NAME_PATTERN, "Lower case words joined by dashes, such as ad-results");

const jsonLength = (value: unknown) => JSON.stringify(value)?.length ?? 0;

// One compiled validator per schema object a client or the server holds.
const compiled = new WeakMap<object, z.ZodType>();

/**
 * The validator a view's JSON Schema compiles to, or the reason it does not. zod's JSON Schema
 * reader is marked experimental, so this is its one caller.
 */
function validatorOf(schema: Record<string, unknown>): z.ZodType | string {
  const known = compiled.get(schema);
  if (known) return known;
  try {
    const validator = z.fromJSONSchema(schema as Parameters<typeof z.fromJSONSchema>[0]);
    compiled.set(schema, validator);
    return validator;
  } catch (error) {
    return `the schema is not a JSON Schema that can be read (${error instanceof Error ? error.message : String(error)})`;
  }
}

/** Why `schema` is not a JSON Schema data can be checked against, or null when it is one. */
export function jsonSchemaProblem(schema: Record<string, unknown>): string | null {
  const validator = validatorOf(schema);
  return typeof validator === "string" ? validator : null;
}

/**
 * What keeps `data` from meeting a view's `schema`, in a line a Bot can act on, or null when it
 * meets it: the first few places that do not, by their path in the data.
 */
export function viewDataProblem(schema: Record<string, unknown>, data: unknown): string | null {
  const validator = validatorOf(schema);
  if (typeof validator === "string") return validator;
  const result = validator.safeParse(data);
  if (result.success) return null;
  return result.error.issues
    .slice(0, 3)
    .map((issue) => {
      const path = issue.path.map(String).join(".");
      return path ? `${path}: ${issue.message}` : issue.message;
    })
    .join("; ");
}

/** A JSON Schema of an object, short enough for every Bot's tools, that compiles. */
export const viewSchemaSchema = z
  .record(z.string(), z.unknown())
  .refine((schema) => jsonLength(schema) <= VIEW_SCHEMA_MAX, {
    message: `At most ${VIEW_SCHEMA_MAX} characters of JSON`,
  })
  .superRefine((schema, ctx) => {
    const validator = validatorOf(schema);
    if (typeof validator === "string") ctx.addIssue({ code: "custom", message: validator });
  });

export const saveViewInputSchema = z
  .object({
    name: viewNameSchema,
    /** What the view shows, as a person reads it: `Ad results`. */
    title: z.string().trim().min(1).max(VIEW_TITLE_MAX),
    /** When a Bot should draw a reply with it: `Results of ad campaigns by period and platform`. */
    use: z.string().trim().min(1).max(VIEW_USE_MAX),
    /**
     * The HTML page. It reads the reply's data from `window.novogent.data`, and may use the kit's
     * classes, `window.novogent.format` and `window.hermes.send` as a `::preview` page does.
     */
    template: z.string().min(1).max(VIEW_TEMPLATE_MAX),
    /** The JSON Schema every reply's data must meet. */
    schema: viewSchemaSchema,
    /** Data that meets the schema, drawn wherever the view is shown without a reply. */
    sample: z.unknown(),
  })
  .superRefine((input, ctx) => {
    if (input.sample === undefined || jsonLength(input.sample) > VIEW_DATA_MAX) {
      ctx.addIssue({
        code: "custom",
        path: ["sample"],
        message: `Data that meets the schema, at most ${VIEW_DATA_MAX} characters of JSON`,
      });
      return;
    }
    const problem = viewDataProblem(input.schema, input.sample);
    if (problem) ctx.addIssue({ code: "custom", path: ["sample"], message: problem });
  });
export type SaveViewInput = z.infer<typeof saveViewInputSchema>;

/** Who saved or removed a view: a person by their name, a Bot by its profile, or the server. */
export const viewActorSchema = z.object({
  kind: z.enum(ACTOR_KINDS),
  id: z.string().nullable(),
  name: z.string().nullable(),
});

/** A view as it stands, without its page: what a Bot needs to draw a reply with it. */
export const viewSummarySchema = z.object({
  name: viewNameSchema,
  title: z.string(),
  use: z.string(),
  schema: z.record(z.string(), z.unknown()),
  /** The current version, whose page `views.version` reads. */
  version: z.string(),
  at: z.number(),
  by: viewActorSchema,
});
export type ViewSummary = z.infer<typeof viewSummarySchema>;

/** One version of a view, with the page it draws. */
export const viewVersionSchema = z.object({
  id: z.string(),
  name: viewNameSchema,
  title: z.string(),
  use: z.string(),
  template: z.string(),
  schema: z.record(z.string(), z.unknown()),
  sample: z.unknown(),
  at: z.number(),
});
export type ViewVersion = z.infer<typeof viewVersionSchema>;

/** A version as a screen draws it: `css` is its Tailwind classes and icons, compiled. */
export const drawnViewSchema = viewVersionSchema.extend({ css: z.string() });

/** When each version of a view took over, oldest first; a removal is a version that draws nothing. */
export const viewHistorySchema = z.array(
  z.object({ id: z.string(), at: z.number(), removed: z.boolean() }),
);
export type ViewHistory = z.infer<typeof viewHistorySchema>;

export { viewValuesSchema } from "@novogent/api/schemas/company";
export type { ViewValues } from "@novogent/api/schemas/company";
