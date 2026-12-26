import { z } from "zod";

import { answerStyleSchema, botDraftSchema, botIdSchema, newProfileNameSchema } from "./bots.ts";
import { installationChoiceSchema } from "./enrollment.ts";
import { startersSchema } from "./starters.ts";
import { templateLanguageSchema } from "./template-format.ts";

// Bot templates shared by link: a Bot's instructions, skills and routines as a Hermes profile
// distribution, never its files, memory, chats or keys. A link is another Novogent's
// `/api/templates/<token>` or the https address of a Hermes distribution's git repository.

export const TEMPLATE_LINK_MAX = 2000;
const PARTS_MAX = 200;
const partName = z.string().trim().min(1).max(200);

/** The parts a person shares of a Bot, or keeps of a template: skills by name, routines by id. */
export const templateChoiceSchema = z.object({
  instructions: z.boolean(),
  skills: z.array(partName).max(PARTS_MAX),
  routines: z.array(partName).max(PARTS_MAX),
});
export type TemplateChoiceInput = z.infer<typeof templateChoiceSchema>;

/** What a Bot can share: its instructions if it has any, its own skills, its routines. */
export const templateSourcesSchema = z.object({
  instructions: z.boolean(),
  skills: z.array(z.object({ name: z.string(), description: z.string() })),
  routines: z.array(
    z.object({ id: z.string(), name: z.string(), schedule: z.string().nullable() }),
  ),
});
export type TemplateSources = z.infer<typeof templateSourcesSchema>;

/**
 * What a shared copy is searched for. `key` blocks the link until it is replaced; `looksLikeKey` is
 * a sentence such as "password: ask Ayla", which an owner may keep.
 */
export const PRIVATE_KINDS = [
  "key",
  "looksLikeKey",
  "email",
  "phone",
  "path",
  "name",
  "customer",
] as const;
export type PrivateKind = (typeof PRIVATE_KINDS)[number];

export const PRIVATE_REPLACEMENT_MAX = 200;

/** A private detail in the parts a person shares, in the sentence that says it. */
export const privateFindSchema = z.object({
  id: z.string(),
  kind: z.enum(PRIVATE_KINDS),
  /** The detail; of a key only its start. */
  text: z.string(),
  before: z.string(),
  after: z.string(),
  place: z.enum(["instructions", "skill", "routine", "about"]),
  /** The skill or routine it is in. */
  name: z.string().nullable(),
  /** How often the shared parts say it; one choice covers all of them. */
  times: z.number(),
});
export type PrivateFind = z.infer<typeof privateFindSchema>;

/** What an owner chose for a find: the words that stand in for it, or null to keep it. */
export const privateChoiceSchema = z.object({
  id: z.string().min(1).max(64),
  replacement: z
    .string()
    .trim()
    .max(PRIVATE_REPLACEMENT_MAX)
    .regex(/^[^\r\n]*$/)
    .nullable()
    .meta({ description: "The words in its place, such as [email]; null keeps it as it is." }),
});
export type PrivateChoice = z.infer<typeof privateChoiceSchema>;

/** How many different details of a kind were replaced in a shared copy. */
export const privateCountSchema = z.object({
  kind: z.enum(PRIVATE_KINDS),
  count: z.number().int().positive(),
});
export type PrivateCount = z.infer<typeof privateCountSchema>;

/** A link a Bot is shared by, still open, with what it carries by name. */
export const templateShareSchema = z.object({
  id: z.string(),
  botId: botIdSchema,
  instructions: z.boolean(),
  skills: z.array(z.string()),
  routines: z.array(z.string()),
  sharedBy: z.string().nullable(),
  createdAt: z.number(),
  /** The private details replaced in the copy it carries. */
  replaced: z.array(privateCountSchema),
});
export type TemplateShare = z.infer<typeof templateShareSchema>;

/** A new share with its token, which only this answer carries; the client builds the link. */
export const newTemplateShareSchema = z.object({
  share: templateShareSchema,
  token: z.string(),
});

const sharedPartsSchema = templateChoiceSchema.extend({
  botId: botIdSchema,
  /** The language of the starters it shares, for a Bot that shows its template's. */
  language: templateLanguageSchema.default("en"),
});
const someParts = (choice: TemplateChoiceInput) =>
  choice.instructions || choice.skills.length + choice.routines.length > 0;
const NO_PARTS = { message: "A template carries at least one part" };

/** The parts to search for private details before their link is made. */
export const reviewTemplateInputSchema = sharedPartsSchema.refine(someParts, NO_PARTS);
export type ReviewTemplateInput = z.infer<typeof reviewTemplateInputSchema>;

export const shareTemplateInputSchema = sharedPartsSchema
  .extend({
    details: z.array(privateChoiceSchema).max(5000).default([]).meta({
      description:
        "One choice for each find of `templates.review`, made by the person who shares it.",
    }),
  })
  .refine(someParts, NO_PARTS);
export type ShareTemplateInput = z.infer<typeof shareTemplateInputSchema>;

export const templateLinkSchema = z.string().trim().min(1).max(TEMPLATE_LINK_MAX);

/** A text file of a template, so a person reads all of it before it comes in. */
export const templateTextSchema = z.object({ path: z.string(), content: z.string() });
export type TemplateText = z.infer<typeof templateTextSchema>;

const templateDigestSchema = z.string().regex(/^[0-9a-f]{64}$/);

/** A template read from its link, every part shown whole for the person to review. */
export const templatePreviewSchema = z.object({
  /** `novogent` for another Novogent's link, `hermes` for a distribution's git repository. */
  source: z.enum(["novogent", "hermes"]),
  name: z.string(),
  description: z.string(),
  instructions: z.string().nullable(),
  /** How its Bot answers; it comes with the instructions. */
  answerStyle: answerStyleSchema,
  /** The ways to start a chat with it; they come with the instructions. */
  starters: startersSchema,
  skills: z.array(
    z.object({
      name: z.string(),
      description: z.string(),
      /** Every file installed with it, SKILL.md first. */
      files: z.array(templateTextSchema),
    }),
  ),
  routines: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      prompt: z.string(),
      /** When it really runs, never a label its author wrote, and the zone those times are in. */
      schedule: z.string().nullable(),
      timezone: z.string().nullable(),
      /** The skills each run loads. */
      skills: z.array(z.string()),
      /** After how many runs it ends; null runs on. */
      times: z.number().nullable(),
    }),
  ),
  /** What the template ships that is never brought in: model settings, connections, plugins. */
  leftOut: z.array(z.string()),
  /** The private details its owner replaced before sharing it. */
  replaced: z.array(privateCountSchema),
  /** Names all of the above as it was read; an install gives it back. */
  digest: templateDigestSchema,
});
export type TemplatePreview = z.infer<typeof templatePreviewSchema>;

/**
 * Creates `profileName` from the template at `link`, with the parts the person kept. `digest` is the
 * preview's own: a link that no longer answers with what was read is refused.
 */
export const installTemplateInputSchema = templateChoiceSchema.extend({
  home: installationChoiceSchema,
  link: templateLinkSchema,
  digest: templateDigestSchema,
  profileName: newProfileNameSchema,
  name: botDraftSchema.shape.name,
  hue: botDraftSchema.shape.hue,
  role: botDraftSchema.shape.role,
});

/** The JSON a Novogent template link answers with. */
export const templateLinkPayloadSchema = z.object({
  kind: z.literal("novogent-template"),
  version: z.literal(1),
  files: z.array(z.strictObject({ path: z.string().max(512), content: z.string() })).max(400),
  replaced: z.array(privateCountSchema).max(PRIVATE_KINDS.length).default([]),
});
export type TemplateLinkPayload = z.infer<typeof templateLinkPayloadSchema>;
