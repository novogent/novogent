import { installationChoiceSchema } from "./enrollment.ts";
import { z } from "zod";

import { botIdSchema } from "@novogent/api/schemas/bots";
import { ACTOR_KINDS, appAskLimitsSchema } from "@novogent/api/schemas/company";
import { PAGE_FONTS } from "@novogent/tokens/page";

import {
  APP_NAME_MAX,
  APP_NAME_MIN,
  APP_NAME_PATTERN,
  APP_PATH,
  APP_PATH_MAX,
} from "./app-path.ts";
import { COMPANY_BOT_ID } from "./bot-id.ts";
import { isFolderPath } from "./folder-path.ts";
import { participantSchema } from "./participant.ts";
import { jsonSchemaProblem, viewDataProblem } from "./views.ts";

// Company apps (ADR-028): a web project a Bot builds in the working folder and publishes, opened from
// the rail in an isolated frame that reaches company data only through its host, as the person
// looking at it. Every client imports these, so they hold zod only.

export const APP_TITLE_MAX = 40;
export const APP_DESCRIPTION_MAX = 280;
/** The file in an app's folder that describes it. */
export const APP_MANIFEST = "novogent-app.json";
export const APP_MANIFEST_MAX = 64 * 1024;
/** The most a published build holds, so a stray folder (node_modules) cannot fill the database. */
export const APP_BUILD_LIMITS = {
  files: 1_000,
  fileBytes: 10 * 1024 * 1024,
  totalBytes: 25 * 1024 * 1024,
} as const;
/** The most an app's server part holds: Python and the small files it reads beside it. */
export const APP_BACKEND_LIMITS = {
  files: 200,
  fileBytes: 1024 * 1024,
  totalBytes: 5 * 1024 * 1024,
} as const;
/** The largest body a page sends its server part, in characters of JSON. */
export const APP_BACKEND_BODY_MAX = 256 * 1024;
/** The largest record, in characters of JSON, and the most records one page of a list returns. */
export const APP_RECORD_MAX = 64 * 1024;
export const APP_RECORDS_PAGE_MAX = 500;
/** The most collections and declared actions an app has, and outside origins it reaches. */
export const APP_COLLECTIONS_MAX = 40;
export const APP_ACTIONS_MAX = 100;
export const APP_NETWORK_MAX = 20;
/** The most pages an app lists under its row on the rail. */
export const APP_PAGES_MAX = 10;
/** The longest problem a page reports, and the most it reports at once. */
export const APP_PROBLEM_MAX = 500;
export const APP_PROBLEMS_PER_REPORT = 10;
/**
 * The longest prompt an app's page sends its Bot, and how soon after the last one. The host sends it
 * as a hidden message (500 characters) behind the app's name, which takes the rest.
 */
export const APP_PROMPT_MAX = 440;
export const APP_PROMPT_GAP_MS = 1_000;

/** The largest file a page puts into its app, and the most one app keeps in all. */
export const APP_UPLOAD_LIMITS = {
  fileBytes: 25 * 1024 * 1024,
  totalBytes: 1024 * 1024 * 1024,
} as const;

/**
 * Who has a collection's records and files: everyone the app is open to, each person only their
 * own, or each person their own and whoever manages the app (its person and the owners) all.
 */
export const APP_COLLECTION_ACCESS = ["shared", "private", "managed"] as const;
export const appCollectionAccessSchema = z.enum(APP_COLLECTION_ACCESS);

/** The longest question a page asks a model, in characters. */
export const APP_ASK_MAX = 32_000;
/** The JSON Schema a page wants an answer in. */
export const askSchemaSchema = z
  .record(z.string(), z.unknown())
  .refine((value) => JSON.stringify(value).length <= 16 * 1024, "At most 16 KB of JSON Schema")
  .superRefine((value, ctx) => {
    // Refused before the model is paid for an answer nothing could check.
    const message = jsonSchemaProblem(value);
    if (message) ctx.addIssue({ code: "custom", message });
  });

export const appNameSchema = z
  .string()
  .min(APP_NAME_MIN)
  .max(APP_NAME_MAX)
  .regex(APP_NAME_PATTERN, "Lower case words joined by dashes, such as customer-list");

/** A collection's name inside an app, `leads` or `open_orders`. */
export const appCollectionSchema = z
  .string()
  .min(1)
  .max(40)
  .regex(/^[a-z][a-z0-9_]*$/, "Lower case letters, digits and underscores, such as open_orders");

/** A record's id inside its collection; one the app does not give is made for it. */
export const appRecordIdSchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]*$/, "Letters, digits and _ . : -");

/** An action an app may call: a procedure's dotted name, or every procedure of an area (`board.*`). */
export const appActionPatternSchema = z
  .string()
  .max(80)
  .regex(
    /^[a-zA-Z]+(?:\.[a-zA-Z]+)*(?:\.\*)?$/,
    "A procedure's name, such as board.list, or board.*",
  );

/** An origin outside the company an app's page reaches: https or wss, a host and maybe a port. */
export const appOriginSchema = z
  .string()
  .max(200)
  .regex(
    /^(?:https|wss):\/\/(?:\*\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?::\d{1,5})?$/,
    "An origin such as https://api.example.com (https or wss, no path)",
  );

const jsonLength = (value: unknown) => JSON.stringify(value)?.length ?? 0;

/**
 * A page of an app's own, as its address in Novogent names it after `/apps/<name>/`: `orders` or
 * `orders/42`, and the empty path for its home.
 */
export const appPagePathSchema = z
  .string()
  .max(APP_PATH_MAX)
  .regex(APP_PATH, "A path such as orders/42, without a leading slash");

/** A page the rail lists under an app while it is open. */
export const appPageSchema = z.object({
  path: z.string(),
  title: z.string(),
});
export type AppPage = z.infer<typeof appPageSchema>;

/** A folder of the working folder, "/"-separated and relative, which holds an app's manifest. */
export const appFolderSchema = z
  .string()
  .trim()
  .min(1)
  .max(512)
  .transform((path) => path.replace(/\/+$/, ""))
  .refine((path) => path !== "" && isFolderPath(path), "A folder inside the working folder");

/** The largest page published as an app of its own. */
export const APP_PAGE_MAX = 2 * 1024 * 1024;

/** An HTML file of the working folder published as an app of one page. */
export const appPageFileSchema = z
  .string()
  .trim()
  .max(512)
  .regex(/\.html?$/i, "An HTML file")
  .refine(isFolderPath, "A file inside the working folder");

/**
 * `novogent-app.json`: what an app is, where its build is and what it may reach. Unknown keys are
 * refused, so a misspelt one is told rather than ignored.
 */
export const appManifestSchema = z
  .object({
    name: appNameSchema,
    title: z.string().trim().min(1).max(APP_TITLE_MAX),
    description: z.string().trim().max(APP_DESCRIPTION_MAX).default(""),
    /** A Lucide icon's name, such as `users`; the rail draws it. */
    icon: z
      .string()
      .max(64)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .default("app-window"),
    /**
     * The pages the rail lists under the app's row while it is open, in this order; the row itself
     * opens the home, the empty path.
     */
    pages: z
      .array(
        z
          .object({
            path: appPagePathSchema.min(1),
            title: z.string().trim().min(1).max(APP_TITLE_MAX),
          })
          .strict(),
      )
      .max(APP_PAGES_MAX)
      .refine(
        (pages) => new Set(pages.map((page) => page.path)).size === pages.length,
        "Each page has a path of its own",
      )
      .default([]),
    /** Company Bot ID for prompts. Defaults to the publishing Bot, then the company's main Bot. */
    bot: z.string().regex(COMPANY_BOT_ID).optional(),
    /** The build's folder inside the app's folder, holding `index.html`. */
    build: z
      .string()
      .max(200)
      .transform((path) => path.replace(/\/+$/, ""))
      .refine((path) => path !== "" && isFolderPath(path), "A folder inside the app's folder")
      .default("dist"),
    /**
     * The server part's folder inside the app's folder, holding `app.py`; Hermes runs it. Only an
     * owner's own message publishes one or changes it.
     */
    backend: z
      .string()
      .max(200)
      .transform((path) => path.replace(/\/+$/, ""))
      .refine((path) => path !== "" && isFolderPath(path), "A folder inside the app's folder")
      .optional(),
    actions: z.array(appActionPatternSchema).max(APP_ACTIONS_MAX).default([]),
    network: z.array(appOriginSchema).max(APP_NETWORK_MAX).default([]),
    /** Whether the page asks a model with `novogent.ask`; each call costs what a Bot's does. */
    ask: z.boolean().default(false),
    collections: z
      .record(
        appCollectionSchema,
        z
          .object({
            schema: z.record(z.string(), z.unknown()).optional(),
            access: appCollectionAccessSchema.default("shared"),
          })
          .strict()
          .refine(
            (value) => jsonLength(value.schema ?? {}) <= 16 * 1024,
            "At most 16 KB of JSON Schema",
          ),
      )
      .refine(
        (value) => Object.keys(value).length <= APP_COLLECTIONS_MAX,
        `At most ${APP_COLLECTIONS_MAX} collections`,
      )
      .default({}),
  })
  .strict();
export type AppManifest = z.infer<typeof appManifestSchema>;

/**
 * What keeps `data` from being a record of a collection with `schema`, in a line a Bot or a page
 * acts on, or null when it is one: too large, or not meeting the schema.
 */
export function appRecordProblem(
  schema: Record<string, unknown> | null,
  data: unknown,
): string | null {
  if (jsonLength(data) > APP_RECORD_MAX)
    return `A record holds at most ${APP_RECORD_MAX} characters of JSON`;
  return schema ? viewDataProblem(schema, data) : null;
}

const authorSchema = z.object({
  kind: z.enum(ACTOR_KINDS),
  id: z.string().nullable(),
});
const validAuthor = ({ kind, id }: z.infer<typeof authorSchema>) =>
  kind !== "bot" || botIdSchema.safeParse(id).success;

const actorSchema = authorSchema
  .extend({
    /** The person's name, or the Bot's id; null for the server. */
    name: z.string().nullable(),
  })
  .refine(validAuthor);

/** Something a publish found wrong in the build without refusing it. */
export const appBuildProblemSchema = z.object({
  file: z.string().nullable(),
  message: z.string(),
});
export type AppBuildProblem = z.infer<typeof appBuildProblemSchema>;

/** An app as it stands: what the rail and the Apps page show. */
export const appSummarySchema = z.object({
  name: appNameSchema,
  title: z.string(),
  description: z.string(),
  icon: z.string(),
  /** The icon as an SVG `data:` address, which a screen uses as a mask so it takes the ink colour. */
  iconMask: z.string(),
  pages: z.array(appPageSchema),
  bot: botIdSchema,
  sourceInstallationId: z.uuid(),
  backendInstallationId: z.uuid().nullable(),
  folder: z.string(),
  version: z.string(),
  at: z.number(),
  by: actorSchema,
  actions: z.array(z.string()),
  network: z.array(z.string()),
  /** Its page may ask the model of its Bot, within the app's daily limits. */
  ask: z.boolean(),
  collections: z.array(
    z.object({ name: z.string(), schema: z.boolean(), access: appCollectionAccessSchema }),
  ),
  files: z.number().int().min(0),
  bytes: z.number().int().min(0),
  /** The server part Hermes runs for the app; null for an app with none. */
  backend: z.object({ files: z.number().int().min(1), bytes: z.number().int().min(0) }).nullable(),
  problems: z.array(appBuildProblemSchema),
  /** Who the app is open to, and what the reader may do with it. */
  access: z.object({
    /** The reader opens it. False only for an owner, who manages an app closed to them. */
    opens: z.boolean(),
    /** The reader publishes its next version and puts an earlier one back. */
    publishes: z.boolean(),
    removes: z.boolean(),
    /** The reader decides who it is open to. */
    decides: z.boolean(),
    everyone: z.boolean(),
    /** How many people it was opened to by name, besides its person. */
    people: z.number().int().min(0),
    /** Whose app it is; null once their account is gone. */
    person: participantSchema.nullable(),
  }),
});
export type AppSummary = z.infer<typeof appSummarySchema>;

/** Who an app is open to: its person and either everyone or the people chosen by name. */
export const appAudienceSchema = z.object({
  person: participantSchema.nullable(),
  everyone: z.boolean(),
  people: z.array(participantSchema),
});
export type AppAudience = z.infer<typeof appAudienceSchema>;

/** The audience with everyone it could be opened to, its person left out. */
export const appAudienceStateSchema = appAudienceSchema.extend({
  choices: z.array(participantSchema),
});
export type AppAudienceState = z.infer<typeof appAudienceStateSchema>;

export const setAppAskLimitsInputSchema = z.strictObject({
  name: appNameSchema,
  ...appAskLimitsSchema.shape,
});

/** What an app may spend a day on the model calls its page asks for, and what it spent today. */
export const appAskStateSchema = z.object({
  ...appAskLimitsSchema.shape,
  today: z.object({ calls: z.number().int().min(0), cost: z.number().min(0) }),
});
export type AppAskState = z.infer<typeof appAskStateSchema>;

const audienceChoice = z.strictObject({
  everyone: z.boolean(),
  people: z.array(z.string().min(1).max(200)).max(1_000),
});
export const setAppAudienceInputSchema = z.strictObject({
  name: appNameSchema,
  /** The audience on the screen; the change is refused when it has moved on since. */
  seen: audienceChoice,
  next: audienceChoice,
});

/** When each version of an app took over, oldest first; a removal is a version too. */
export const appHistorySchema = z.array(
  z.object({
    id: z.string(),
    at: z.number(),
    removed: z.boolean(),
    by: actorSchema,
    sourceInstallationId: z.uuid(),
    backendInstallationId: z.uuid().nullable(),
  }),
);
export type AppHistory = z.infer<typeof appHistorySchema>;

export const publishAppInputSchema = z
  .strictObject({
    home: installationChoiceSchema.optional(),
    folder: appFolderSchema
      .optional()
      .describe("The app's folder in the working folder, holding novogent-app.json and its build."),
    page: appPageFileSchema
      .optional()
      .describe(
        "Or a live page people already use, one HTML file published as it stands. A new app is built from the guide's app template instead, for Novogent's own controls.",
      ),
  })
  .refine(({ folder, page }) => (folder === undefined) !== (page === undefined), {
    message: "Name the app's folder or its page, one of the two",
  });

export const publishedAppSchema = z.object({
  app: appSummarySchema,
  /** False when the build and manifest were the same as the current version's. */
  changed: z.boolean(),
});

const grant = z.string().min(1).max(64);
/** An earlier version a screen shows; its page reads the app's records and changes nothing. */
const earlierVersion = z.string().min(1).max(64).optional();
const bridge = { app: appNameSchema, grant, version: earlierVersion };

export const openAppInputSchema = z.object({ name: appNameSchema, version: earlierVersion });
export const restoreAppInputSchema = z.object({
  name: appNameSchema,
  version: z.string().min(1).max(64).describe("The version's id, from apps.history"),
});

/** What a screen needs to open an app: the address of its page and what it shows. */
export const openAppSchema = z.object({
  version: z.string(),
  /** A version before the current one, which only reads. */
  earlier: z.boolean(),
  /** The signed-in host keeps this grant. The sandbox only receives the static file URL. */
  grant,
  /** The frame's address on the server, relative to its origin; it holds for at least 12 hours. */
  url: z.string(),
  title: z.string(),
  bot: botIdSchema,
  /** The fonts the host hands the page. */
  fonts: z.array(z.enum(PAGE_FONTS.map(({ family }) => family))),
});
export type OpenApp = z.infer<typeof openAppSchema>;

/** An action an app's page asks the host to run, as the person looking at it. */
export const appCallInputSchema = z.strictObject({
  ...bridge,
  action: z.string().min(1).max(80),
  input: z.unknown().optional(),
});

/** Only the published version selects the recipient of a hidden prompt. */
export const appPromptInputSchema = z.strictObject({
  ...bridge,
  prompt: z.string().trim().min(1).max(APP_PROMPT_MAX),
});

/** A path below the server part's address. */
export const appBackendPathSchema = z
  .string()
  .max(APP_PATH_MAX)
  .regex(APP_PATH, "A path such as orders/42, without a leading slash");

/** A request an app's page or a Bot makes to the app's server part, as the person it is made for. */
export const appBackendInputSchema = z.object({
  app: appNameSchema,
  /** Required on the bridge. Direct calls use the caller's own authority. */
  grant: grant.optional(),
  method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE"]).default("GET"),
  path: appBackendPathSchema.default(""),
  query: z.record(z.string().max(100), z.string().max(2000)).optional(),
  body: z
    .unknown()
    .optional()
    .refine(
      (value) => value === undefined || jsonLength(value) <= APP_BACKEND_BODY_MAX,
      `At most ${APP_BACKEND_BODY_MAX} characters of JSON`,
    ),
});

/** The server part's answer: its status and its body, JSON parsed and anything else as text. */
export const appBackendAnswerSchema = z.object({
  status: z.number().int(),
  body: z.unknown(),
});

/** Whose a record or a file is; null in a shared collection. */
const keptFor = z.object({ id: z.string(), name: z.string().nullable() }).nullable();

export const appRecordSchema = z.object({
  id: z.string(),
  data: z.unknown(),
  revision: z.number().int().min(1),
  createdAt: z.number(),
  at: z.number(),
  by: authorSchema.refine(validAuthor),
  person: keptFor,
});
export type AppRecord = z.infer<typeof appRecordSchema>;

export const appAskInputSchema = z.object({
  ...bridge,
  prompt: z.string().trim().min(1).max(APP_ASK_MAX),
  schema: askSchemaSchema.optional(),
});
/** `data` is the answer read as JSON, for a question that gave a schema. */
export const appAskAnswerSchema = z.object({ text: z.string(), data: z.unknown().optional() });

const recordPlace = { app: appNameSchema, collection: appCollectionSchema };

const onePerson = z
  .string()
  .min(1)
  .max(64)
  .optional()
  .describe("In a managed collection, only this person's; left out, all the reader may see");

export const appRecordsInputSchema = z.object({
  ...recordPlace,
  person: onePerson,
  /** The id after which the page starts, from the last page's `next`. */
  after: appRecordIdSchema.optional(),
  limit: z.number().int().min(1).max(APP_RECORDS_PAGE_MAX).default(100),
});
export const appRecordsPageSchema = z.object({
  records: z.array(appRecordSchema),
  /** Where the next page starts; null after the last. */
  next: z.string().nullable(),
});

export const appRecordInputSchema = z.object({ ...recordPlace, id: appRecordIdSchema });

export const putAppRecordInputSchema = z.object({
  ...recordPlace,
  /** Absent for a new record, whose id is made for it. */
  id: appRecordIdSchema.optional(),
  data: z.unknown(),
  /**
   * The revision the write was made against: the write is refused when the record has moved on
   * since, and 0 refuses one that already exists. Absent writes over whatever stands.
   */
  revision: z.number().int().min(0).optional(),
});

/** A file people put into an app, kept in one of its collections. */
export const appUploadSchema = z.object({
  id: z.string(),
  collection: z.string(),
  name: z.string(),
  type: z.string(),
  size: z.number().int().min(0),
  at: z.number(),
  person: keptFor,
});
export type AppUpload = z.infer<typeof appUploadSchema>;

const uploadId = z.string().regex(/^[A-Za-z0-9_-]{16}$/, "A file's id, as its upload gave it");

export const putAppUploadInputSchema = z.object({
  ...bridge,
  collection: appCollectionSchema,
  file: z.file().max(APP_UPLOAD_LIMITS.fileBytes),
});
export const openAppUploadInputSchema = z.object({ ...bridge, id: uploadId });
export const appUploadInputSchema = z.object({ app: appNameSchema, id: uploadId });
export const appUploadsInputSchema = z.object({
  ...recordPlace,
  person: onePerson,
  after: uploadId.optional(),
  limit: z.number().int().min(1).max(APP_RECORDS_PAGE_MAX).default(100),
});
export const appUploadsPageSchema = z.object({
  files: z.array(appUploadSchema),
  next: z.string().nullable(),
});

/** What went wrong while a person used an app: an error its page threw, or a call that failed. */
export const appProblemInputSchema = z.object({
  kind: z.enum(["error", "call"]),
  message: z.string().trim().min(1).max(APP_PROBLEM_MAX),
});
export const reportAppProblemsInputSchema = z.strictObject({
  ...bridge,
  version: z.string().min(1).max(64),
  problems: z.array(appProblemInputSchema).min(1).max(APP_PROBLEMS_PER_REPORT),
});

export const appProblemSchema = z.object({
  version: z.string(),
  kind: z.enum(["error", "call"]),
  message: z.string(),
  count: z.number().int().min(1),
  firstAt: z.number(),
  lastAt: z.number(),
});
export type AppProblem = z.infer<typeof appProblemSchema>;
