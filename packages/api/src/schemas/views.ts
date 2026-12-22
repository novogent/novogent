import { z } from "zod";

import { ACTOR_KINDS } from "@novogent/api/schemas/company";

// A view: a page a Bot registered once and every Bot draws a reply's data with, as a fence of its
// own (```view <name>, then the data as JSON). Every client imports these, so they hold zod only.

/** A view's name as a fence names it: lower case words joined by dashes, `ad-results`. */
export const VIEW_NAME_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
export const VIEW_NAME_MAX = 40;
export const VIEW_TITLE_MAX = 60;
export const VIEW_USE_MAX = 200;
/** The longest template, in characters: a page with its styles and scripts in it; it loads nothing. */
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

/** The most checks one piece of data may need: under two seconds when every one of them fails. */
const CHECKS_MAX = 300_000;

/** What a schema asks of one value: `self` of the value alone, `most` of any value under it too. */
interface Cost {
  self: number;
  most: number;
}
const ONE: Cost = { self: 1, most: 1 };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const entriesOf = (value: unknown): [string, unknown][] =>
  typeof value === "object" && value !== null ? Object.entries(value) : [];
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : [value]);
const sum = (all: Cost[], of: keyof Cost) => all.reduce((total, each) => total + each[of], 0);

/**
 * What checking against `root` costs, reading every keyword where zod reads it. Whoever writes a
 * view or an app writes its schema, and every reply and record is checked on the server's one
 * thread, so what has no bound is refused: a regular expression, and a definition that names itself.
 */
function costOf(root: Record<string, unknown>): Cost {
  // zod looks every reference up in one of the two, whichever of them it names.
  if (root.$defs !== undefined && root.definitions !== undefined)
    throw new Error('it keeps definitions in two places; keep them all in "$defs"');
  const table = root.$defs ?? root.definitions;
  const named = new Map<string, Cost | null>();
  const definition = (name: string): Cost => {
    const known = named.get(name);
    if (known) return known;
    if (known === null)
      throw new Error(`"${name}" leads back to itself; write the levels it needs out`);
    if (!isRecord(table) || !Object.hasOwn(table, name))
      throw new Error(`Reference not found: ${name}`);
    named.set(name, null);
    const cost = measure(table[name]);
    named.set(name, cost);
    return cost;
  };
  const refer = (ref: string): Cost => {
    const [place = "", key = ""] = ref.replace(/^#\/?/, "").split("/");
    if (place === "")
      throw new Error(`"${ref}" leads back to itself; write the levels it needs out`);
    if (place !== "$defs" && place !== "definitions")
      throw new Error(`Reference not found: ${ref}`);
    return definition(key.replace(/~1/g, "/").replace(/~0/g, "~"));
  };
  const measure = (schema: unknown): Cost => {
    if (!isRecord(schema)) return ONE;
    if (schema.pattern !== undefined || schema.patternProperties !== undefined)
      throw new Error(
        'a view or an app takes no regular expression, so leave out "pattern" and "patternProperties"; use "format", "enum", "minLength" or "maxLength"',
      );
    // zod builds the whole schema again for each type, so a repeated one doubles at every level.
    const types = list(schema.type);
    if (new Set(types).size < types.length) throw new Error('a "type" names each type once');
    const costs = (...schemas: unknown[]) =>
      schemas.filter((each) => each !== undefined).map((each) => measure(each));
    // Each branch reads the same value again, and stands beside a reference as well.
    const branches = costs(...[schema.anyOf, schema.oneOf, schema.allOf, schema.not].flatMap(list));
    if (typeof schema.$ref === "string") branches.push(refer(schema.$ref));
    // Each field is looked for in every object, and a value inside meets one of these.
    const fields = costs(
      ...entriesOf(schema.properties).map(([, field]) => field),
      ...list(schema.prefixItems),
      ...list(schema.items),
    );
    const rest = costs(schema.additionalProperties, schema.additionalItems);
    // Every value inside meets these too, beside its own.
    const again = sum(costs(schema.contains, schema.propertyNames), "most");
    const unique = schema.uniqueItems === true ? 1 : 0;
    const below = [...fields, ...rest].reduce((most, each) => Math.max(most, each.most), 1);
    // A list of words is one lookup; a list of anything else is tried one by one.
    const choices = Array.isArray(schema.enum) ? schema.enum : [];
    const tried = choices.every((each) => typeof each === "string") ? 0 : choices.length;
    const own = types.length + tried;
    return {
      self: own + sum(branches, "self"),
      most: Math.max(own + sum(fields, "self"), below + again + unique) + sum(branches, "most"),
    };
  };
  // Those nothing refers to are read as well, so no way of reaching one goes unmeasured.
  for (const [name] of entriesOf(table)) definition(name);
  return measure(root);
}

/** How many characters of text cost about as much to check as one more value. */
const TEXT_STEP = 128;

/** How many values `data` holds, itself included; a long text or name counts as several. */
function valuesIn(data: unknown): number {
  let count = 0;
  const left = [data];
  while (left.length > 0) {
    const value = left.pop();
    count += 1 + (typeof value === "string" ? Math.floor(value.length / TEXT_STEP) : 0);
    for (const [name, inner] of entriesOf(value)) {
      count += Math.floor(name.length / TEXT_STEP);
      left.push(inner);
    }
  }
  return count;
}

interface Validator {
  type: z.ZodType;
  cost: Cost;
}

// One compiled validator per schema object a client or the server holds.
const compiled = new WeakMap<object, Validator>();

/**
 * The validator a view's JSON Schema compiles to, or the reason it does not. zod's JSON Schema
 * reader is marked experimental, so this is its one caller.
 */
function validatorOf(schema: Record<string, unknown>): Validator | string {
  const known = compiled.get(schema);
  if (known) return known;
  try {
    // Measured as the plain JSON zod compiles, not as an object that only turns into it.
    const plain: Record<string, unknown> = JSON.parse(JSON.stringify(schema));
    const cost = costOf(plain);
    if (cost.most > CHECKS_MAX) throw new Error("it asks too much of one value");
    const type = z.fromJSONSchema(plain as Parameters<typeof z.fromJSONSchema>[0]);
    compiled.set(schema, { type, cost });
    return { type, cost };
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
  if (valuesIn(data) * validator.cost.most > CHECKS_MAX)
    return "there are too many values here for a schema with this many fields and alternatives; send fewer, or simplify the schema";
  const result = validator.type.safeParse(data);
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
