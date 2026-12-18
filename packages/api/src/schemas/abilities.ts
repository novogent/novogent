import { z } from "zod";

import { secretValues } from "./secret";

/**
 * What a Bot can do: its know-how (Hermes skills of its profile) and its tool families (Hermes
 * toolsets). Technical names travel for the details line only.
 */

// Names come from SKILL.md front matter and plugin keys, so any printable text is allowed; they
// reach Hermes only in a JSON body, a query value or an encoded path segment.
const printable = (text: string) =>
  Array.from(text).every((char) => {
    const code = char.codePointAt(0) ?? 0;
    return code >= 0x20 && code !== 0x7f;
  });

/** A skill's load name: its declared name, or a relative path for a same-named duplicate. */
export const skillNameSchema = z
  .string()
  .min(1)
  .max(200)
  .refine((name) => printable(name) && !name.split("/").includes(".."), "A skill name");

/**
 * Where a skill came from: `learned` (the Bot wrote it while working), `taught` (a person taught
 * it), `made` (written into this Bot without a mark of who), `installed` (from the skills hub),
 * `company` (from the company's know-how, a folder every Bot reads) or `builtIn` (shipped with
 * Hermes).
 */
export const skillOriginSchema = z.enum([
  "learned",
  "taught",
  "made",
  "installed",
  "company",
  "builtIn",
]);
export type SkillOrigin = z.infer<typeof skillOriginSchema>;

export const skillSchema = z.object({
  name: skillNameSchema,
  category: z.string().nullable(),
  description: z.string(),
  on: z.boolean(),
  origin: skillOriginSchema,
  uses: z.number().int().nonnegative(),
  /** The Bot keeps it as written and does not change it. */
  locked: z.boolean(),
});
export type Skill = z.infer<typeof skillSchema>;

/** A skill in the hub, by the identifier Hermes installs it with. */
export const hubIdentifierSchema = z.string().trim().min(1).max(300);

export const hubSkillSchema = z.object({
  identifier: hubIdentifierSchema,
  name: z.string(),
  description: z.string(),
  source: z.string(),
  /** Hermes's trust tier: `builtin`, `trusted` or `community`. */
  trust: z.string(),
  installed: z.boolean(),
});
export type HubSkill = z.infer<typeof hubSkillSchema>;

/** Hermes's install-time scan: `block` refuses the install, `ask` installs on a person's word. */
export const hubScanSchema = z.object({
  policy: z.enum(["allow", "ask", "block"]),
  verdict: z.string(),
  summary: z.string(),
  findings: z.array(
    z.object({ severity: z.string(), description: z.string(), file: z.string().nullable() }),
  ),
});
export type HubScan = z.infer<typeof hubScanSchema>;

export const skillDetailSchema = z.object({
  name: skillNameSchema,
  /** The skill's document as written (front matter and text); shown as plain text. */
  content: z.string(),
});
export type SkillDetail = z.infer<typeof skillDetailSchema>;

/** One change to the Bot's skills, newest first in a list; a person undoes it. */
export const skillChangeSchema = z.object({
  id: z.string().regex(/^[a-f0-9]{6,32}$/),
  at: z.date(),
  /** `bot`: the Bot itself; `review`: its background review; `person`: someone on the team. */
  by: z.enum(["bot", "review", "person"]),
  kind: z.enum(["created", "changed", "removed", "restored"]),
  skill: z.string().min(1).max(200),
  /** False for a change to the company's know-how, which a person edits on the Files page instead. */
  undoable: z.boolean(),
});
export type SkillChange = z.infer<typeof skillChangeSchema>;

/** A toolset key: Hermes's own (`web`, `code_execution`) or a plugin's. */
export const toolNameSchema = z.string().min(1).max(128).refine(printable, "A tool family key");

export const toolFamilySchema = z.object({
  name: toolNameSchema,
  /** Hermes's English title and description, shown only for a family Novogent has no words for. */
  label: z.string(),
  description: z.string(),
  on: z.boolean(),
  /** Its service has what it needs to work (keys, a signed-in account). */
  ready: z.boolean(),
  /** Its tools by their technical names, for the details line. */
  tools: z.array(z.string()),
  /** Whether the caller may turn it on; turning a family off is always allowed. */
  canTurnOn: z.boolean(),
  /**
   * Its service is set up with a setting of its own on the Models page (pictures, voice, the model
   * that reads images), not with `abilities.setUpTool`.
   */
  setUpElsewhere: z.boolean(),
});
export type ToolFamily = z.infer<typeof toolFamilySchema>;

/** A service's name as Hermes gives it, which also picks it. */
export const toolServiceNameSchema = z.string().min(1).max(200).refine(printable, "A service name");

/** A variable a service reads its value from, such as `FIRECRAWL_API_KEY`. */
const serviceKeySchema = z.string().regex(/^[A-Za-z_][A-Za-z0-9_]{0,127}$/);

/**
 * One value a service reads; never the value itself. A `secret` one only a person types, on the
 * family's setup sheet or on the card a Bot's `request_secret` opens.
 */
export const toolServiceFieldSchema = z.object({
  key: serviceKeySchema,
  /** Hermes's English words for it. */
  label: z.string(),
  /** Where to get it. */
  url: z.string().nullable(),
  /** What the service uses when it is left empty. */
  placeholder: z.string().nullable(),
  set: z.boolean(),
  secret: z.boolean(),
});
export type ToolServiceField = z.infer<typeof toolServiceFieldSchema>;

/**
 * A service a family's tools can call. `state`: `ready` to use, `values` waiting for its keys or
 * settings, `install` waiting for a one-time install on the server that choosing it starts,
 * `elsewhere` waiting for a sign-in Novogent does not make here.
 */
export const toolServiceSchema = z.object({
  name: toolServiceNameSchema,
  /** Hermes's English line on it. */
  about: z.string(),
  state: z.enum(["ready", "values", "install", "elsewhere"]),
  /** In use now. */
  chosen: z.boolean(),
  fields: z.array(toolServiceFieldSchema),
});
export type ToolService = z.infer<typeof toolServiceSchema>;

/** A family's services and how it stands; no services for a family with nothing to choose. */
export const toolSetupSchema = z.object({
  name: toolNameSchema,
  on: z.boolean(),
  ready: z.boolean(),
  services: z.array(toolServiceSchema),
});
export type ToolSetup = z.infer<typeof toolSetupSchema>;

/**
 * Sets a family's service up: picks `service`, writes `values` (each one it reads, by its key) and
 * turns the family on when `turnOn`. A value a service marks secret never comes from a Bot.
 */
export const toolSetUpInputSchema = z.object({
  name: toolNameSchema,
  service: toolServiceNameSchema,
  values: secretValues(
    z
      .record(serviceKeySchema, z.string().trim().min(1).max(8192))
      .refine((values) => Object.keys(values).length <= 16),
  ).default({}),
  turnOn: z.boolean().default(false),
});

/** How the family stands after a setup; `settingUp` while Hermes installs what it needs. */
export const toolSetUpResultSchema = z.object({
  on: z.boolean(),
  ready: z.boolean(),
  settingUp: z.boolean(),
});
export type ToolSetUpResult = z.infer<typeof toolSetUpResultSchema>;

/** A plugin's name in Hermes's catalog and in a Bot's profile; never starting with "-". */
export const pluginNameSchema = z.string().regex(/^[a-z0-9][a-z0-9._-]{0,99}$/, "A plugin name");

/** A plugin installed into the Bot, on or off. */
export const botPluginSchema = z.object({
  name: pluginNameSchema,
  description: z.string(),
  version: z.string().nullable(),
  on: z.boolean(),
  /** From Hermes's curated catalog rather than a Git address. */
  fromCatalog: z.boolean(),
  /** Taken out of the catalog since it was installed. */
  removed: z.boolean(),
});
export type BotPlugin = z.infer<typeof botPluginSchema>;

/** An entry of Hermes's curated plugin catalog. */
export const catalogPluginSchema = z.object({
  name: pluginNameSchema,
  title: z.string(),
  description: z.string(),
  maintainer: z.string(),
  /** Hermes's review tier: `official`, `verified` or `community`. */
  tier: z.string(),
  version: z.string().nullable(),
  repo: z.url().nullable(),
  docsUrl: z.url().nullable(),
  /** The tools it adds, by their technical names. */
  tools: z.array(z.string()),
  /** How many points of the Bot's work it hooks into. */
  hooks: z.number().int().nonnegative(),
  /** Settings it reads from the environment, usually a service key. */
  needsKeys: z.array(z.string()),
  knownIssues: z.number().int().nonnegative(),
  /** It needs a newer Hermes than this installation runs. */
  tooNew: z.boolean(),
  installed: z.boolean(),
});
export type CatalogPlugin = z.infer<typeof catalogPluginSchema>;
