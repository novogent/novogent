import { z } from "zod";

import { botIdSchema } from "./bots.ts";
import { ownKey, secretValues } from "./secret.ts";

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

/**
 * When a Bot uses a skill: `off` never, `needed` when its description fits the work, `always` with
 * its whole text in every conversation's instructions.
 */
export const skillUseSchema = z.enum(["off", "needed", "always"]);
export type SkillUse = z.infer<typeof skillUseSchema>;

export const skillSchema = z.object({
  name: skillNameSchema,
  category: z.string().nullable(),
  description: z.string(),
  use: skillUseSchema,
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

/**
 * Where a skill lives: `own` in the Bot, `installed` into it from the hub, `company` in the folder
 * every Bot reads, `fixed` when it is built in or in a folder a person set. Only an own or a company
 * one can be changed or removed, and every one but a fixed one can be turned on for other Bots.
 */
export const skillPlaceSchema = z.enum(["own", "installed", "company", "fixed"]);
export type SkillPlace = z.infer<typeof skillPlaceSchema>;

/** The most text one file beside a skill's SKILL.md holds, as Hermes's skill writer allows. */
const SKILL_FILE_MAX = 100_000;
/** The most files one change writes or removes beside SKILL.md: Hermes applies 20 changes at once. */
const SKILL_FILES_MAX = 19;

/** A file's path in its skill: under `references/`, `templates/`, `scripts/` or `assets/`. */
export const skillFilePathSchema = z
  .string()
  .max(512)
  .regex(
    /^(references|templates|scripts|assets)(\/\w[\w. -]{0,127}){1,6}$/,
    "references/, templates/, scripts/ or assets/ and the file's name",
  );

/** A file beside a skill's SKILL.md: a script its steps run, a reference they read, a template. */
const skillFileSchema = z.object({
  path: skillFilePathSchema,
  content: z.string().max(SKILL_FILE_MAX),
});

export const skillDetailSchema = z.object({
  name: skillNameSchema,
  /** The skill's document as written (front matter and text); shown as plain text. */
  content: z.string(),
  description: z.string(),
  /** The files beside SKILL.md, each with what names its content; `abilities.skillFile` reads one. */
  files: z.array(
    z.object({
      path: z.string(),
      bytes: z.number().int().nonnegative(),
      digest: z.string().max(64),
    }),
  ),
  /** Names this text and its files, which `saveSkill` sends back so it never overwrites newer ones. */
  version: z.string(),
  place: skillPlaceSchema,
});
export type SkillDetail = z.infer<typeof skillDetailSchema>;

/** The longest description a Bot reads whole in its list of skills, where it picks one. */
export const SKILL_DESCRIPTION_MAX = 200;
/** The longest description Hermes keeps; one over the shorter limit stays while it is not changed. */
const SKILL_DESCRIPTION_KEPT = 1024;
export const SKILL_BODY_MAX = 60_000;
export const SKILL_NEW_NAME_MAX = 64;

/** A new skill's name, which is its folder's too. */
export const newSkillNameSchema = z
  .string()
  .regex(/^[a-z0-9][a-z0-9-]*$/, "Lower-case letters, digits and dashes")
  .max(SKILL_NEW_NAME_MAX);

/**
 * A skill as a person writes it: the description says when to use it, which is all the Bot sees
 * until it opens the skill, the body says how, and `files` are what its steps run and read.
 */
export const skillWrittenSchema = z.object({
  description: z.string().trim().min(1).max(SKILL_DESCRIPTION_MAX),
  body: z.string().trim().min(1).max(SKILL_BODY_MAX),
  files: z.array(skillFileSchema).max(SKILL_FILES_MAX).optional(),
});
/** A change to a skill; `files` are written over or added, `remove` names files taken away. */
export const skillSavedSchema = skillWrittenSchema.extend({
  description: z.string().trim().min(1).max(SKILL_DESCRIPTION_KEPT),
  version: z.string().min(1).max(64),
  remove: z.array(skillFilePathSchema).max(SKILL_FILES_MAX).optional(),
});

/** How another Bot stands to a skill: when it uses it, or `other` with a different one of its name. */
export const skillReaderSchema = z.object({
  id: botIdSchema,
  use: skillUseSchema,
  other: z.boolean(),
  state: z.enum(["current", "pending", "localOnly"]),
});
export type SkillReader = z.infer<typeof skillReaderSchema>;

/** Who else uses a skill, and whether a Bot made later starts with it on. */
export const skillReadersSchema = z.object({
  newBots: z.boolean(),
  bots: z.array(skillReaderSchema),
});
export type SkillReaders = z.infer<typeof skillReadersSchema>;

/** One change to the Bot's skills, newest first in a list; a person undoes it. */
export const skillChangeSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{6,32}$/),
  at: z.date(),
  /** `bot`: the Bot itself; `review`: its background review; `person`: someone on the team. */
  by: z.enum(["bot", "review", "person"]),
  kind: z.enum(["created", "changed", "removed", "restored"]),
  skill: z.string().min(1).max(200),
  /** False once the skill changed again, or when nothing kept what would bring it back. */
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
  /** Its service has what it needs (keys, a signed-in account) and it can run on the Bot's computer. */
  ready: z.boolean(),
  /** Its service has what it needs, but the Bot's computer lacks something it runs with. */
  blocked: z.boolean(),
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
  /** Its service has what it needs and it can run on the Bot's computer. */
  ready: z.boolean(),
  settingUp: z.boolean(),
  /** What keeps it from working, in English, when that is known. */
  why: z.string().nullable(),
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
  values: ownKey(
    secretValues(
      z
        .record(serviceKeySchema, z.string().trim().min(1).max(8192))
        .refine((values) => Object.keys(values).length <= 16),
    ),
  ).default({}),
  turnOn: z.boolean().default(false),
});

/** How the family stands after a setup; `settingUp` while Hermes installs what it needs. */
export const toolSetUpResultSchema = z.object({
  on: z.boolean(),
  ready: z.boolean(),
  settingUp: z.boolean(),
  /** What keeps it from working, in English, when that is known. */
  why: z.string().nullable(),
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

/** The newer versions of a Bot's plugins, and whether Hermes installs them by itself once a day. */
export const pluginUpdatesSchema = z.object({
  auto: z.boolean(),
  available: z.array(z.object({ name: z.string(), version: z.string().nullable() })),
});

/** A person's yes to what an update answered: that it adds something, or what the check found. */
export const pluginUpdateAcceptSchema = z.enum(["adds", "caution"]);

/** What came of updating one plugin; in every state but `updated` it stayed as it was. */
export const pluginUpdateSchema = z.object({
  name: z.string(),
  /**
   * `adds` and `caution` wait for a person's yes, `refused` takes none, and `review` is one of the
   * three found while updating every plugin: updating that plugin alone says which.
   */
  state: z.enum(["updated", "current", "adds", "caution", "refused", "review", "failed"]),
  /** What it adds, what Hermes's check found or why it failed, in Hermes's words. */
  notes: z.array(z.string()),
});
export type PluginUpdate = z.infer<typeof pluginUpdateSchema>;

export const pluginUpdateProgressSchema = z.object({
  state: z.enum(["running", "done", "failed"]),
  results: z.array(pluginUpdateSchema),
});

/** A key an installed plugin reads, and whether the Bot holds it; never its value. */
export const pluginKeySchema = z.object({ name: z.string(), saved: z.boolean() });
export type PluginKey = z.infer<typeof pluginKeySchema>;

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
