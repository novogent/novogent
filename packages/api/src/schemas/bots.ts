import {
  AVATAR_BODIES,
  AVATAR_EYES,
  AVATAR_FACEWEAR,
  AVATAR_HEADWEAR,
  AVATAR_NECKWEAR,
} from "@novogent/avatar";
import { z } from "zod";

import { BOT_ID_PATTERN } from "./bot-id.ts";
import { botPictureSchema } from "./picture.ts";

export const botIdSchema = z.string().regex(BOT_ID_PATTERN, "A Bot id is a Hermes profile name");

/**
 * Names Hermes refuses for a new profile, or that collide with a `hermes` subcommand when Hermes
 * writes the profile's command alias (`hermes_cli/profiles.py`), and "new" and "from-link", whose
 * chat addresses would be the new Bot screens' (`/bots/new`, `/bots/from-link`).
 */
export const RESERVED_BOT_IDS: ReadonlySet<string> = new Set([
  "new",
  "from-link",
  "hermes",
  "default",
  "test",
  "tmp",
  "root",
  "sudo",
  "chat",
  "model",
  "gateway",
  "setup",
  "whatsapp",
  "login",
  "logout",
  "status",
  "cron",
  "doctor",
  "dump",
  "config",
  "pairing",
  "skills",
  "tools",
  "mcp",
  "connectors",
  "sessions",
  "insights",
  "version",
  "update",
  "uninstall",
  "profile",
  "plugins",
  "acp",
]);

/** The id a new Bot may take: a profile name that is not reserved. */
export const newBotIdSchema = botIdSchema.refine((id) => !RESERVED_BOT_IDS.has(id), {
  message: "This Bot id is reserved",
});

export const BOT_NAME_MAX = 40;
export const BOT_ROLE_MAX = 80;
/** Instructions are a page or two; Hermes reads the whole SOUL into every turn. */
export const BOT_SOUL_MAX = 20_000;

/**
 * How a Bot answers, kept apart from its instructions: a tone and a length to pick, and the
 * person's own rules on format, language and what to avoid. What each tells the Bot is written once,
 * in Novogent's Hermes plugin (`hermes-plugin/style.py`), whose test compares these names with its own.
 */
export const ANSWER_TONES = ["warm", "plain", "playful", "thoughtful", "direct"] as const;
export const ANSWER_LENGTHS = ["short", "detailed"] as const;
export const ANSWER_RULES_MAX = 1200;
export const answerStyleSchema = z.strictObject({
  /** Null: the tone the instructions give. */
  tone: z.enum(ANSWER_TONES).nullable(),
  /** Null: as long as the question needs. */
  length: z.enum(ANSWER_LENGTHS).nullable(),
  rules: z.string().trim().max(ANSWER_RULES_MAX),
});
export type AnswerStyle = z.infer<typeof answerStyleSchema>;
export type AnswerTone = (typeof ANSWER_TONES)[number];
export type AnswerLength = (typeof ANSWER_LENGTHS)[number];
/** The role a Bot was made from (`templates/roles/<id>`). */
export const botTemplateIdSchema = z
  .string()
  .regex(/^[a-z][a-z0-9-]{0,31}$/)
  .nullable();

/** A colour as lowercase `#rrggbb`, the form Bot Mode keeps too. */
export const botColorSchema = z.string().regex(/^#[0-9a-f]{6}$/);

/**
 * How a Bot looks: its soft body, its eyes, what it wears on its head, face and neck, and its own
 * colour, or null to wear its hue. Novogent keeps it in the profile's ui_meta.
 */
export const botAvatarSchema = z.strictObject({
  body: z.enum(AVATAR_BODIES),
  eyes: z.enum(AVATAR_EYES),
  head: z.enum(AVATAR_HEADWEAR).nullable(),
  face: z.enum(AVATAR_FACEWEAR).nullable(),
  neck: z.enum(AVATAR_NECKWEAR).nullable(),
  color: botColorSchema.nullable(),
});
export type BotAvatar = z.infer<typeof botAvatarSchema>;

export const botSchema = z.object({
  id: botIdSchema,
  name: z.string(),
  /** What the Bot is for, in the words of whoever set it up. */
  description: z.string(),
  /** The hue chosen for the Bot (0-359); null when none was chosen and clients derive one. */
  hue: z.number().int().min(0).max(359).nullable(),
  /** The template the Bot started from, for its job title and chat starters. */
  template: botTemplateIdSchema,
  /** The roster section the Bot is filed under, when someone filed it. */
  section: z.string().nullable(),
  model: z.string().nullable(),
  isDefault: z.boolean(),
  avatar: botAvatarSchema,
  /**
   * Where the server serves the picture the Bot wears instead of its drawn look, relative to the
   * server's address; null while it wears the drawing. The address changes with each new picture.
   */
  image: z.string().nullable(),
  /** Made by chat and not named yet: it asks what it should do and sets itself up. */
  settingUp: z.literal(true).optional(),
});
export type Bot = z.infer<typeof botSchema>;

/** What a new or edited Bot is: the editor's fields as the server stores them. */
export const botDraftSchema = z.object({
  name: z.string().trim().min(1).max(BOT_NAME_MAX),
  hue: z.number().int().min(0).max(359),
  role: z.string().trim().max(BOT_ROLE_MAX),
  /** Its instructions, whole, as Hermes reads them (SOUL.md). */
  soul: z.string().max(BOT_SOUL_MAX),
  /** How it answers; left out, it stays as it is (a new Bot: as its instructions say). */
  answerStyle: answerStyleSchema.optional(),
  template: botTemplateIdSchema,
  /** Its look; left out, it keeps the one it has (a new Bot: the one its id picks). */
  avatar: botAvatarSchema.optional(),
  /**
   * A picture to wear instead of its drawn look, or null to take it off and wear the drawing again;
   * left out, it keeps what it wears (a new Bot: its drawing).
   */
  image: botPictureSchema.nullable().optional(),
});
export type BotDraftInput = z.infer<typeof botDraftSchema>;

/**
 * What a message sent while the Bot writes a reply does: change the reply's course at once
 * (`redirect`), join the work at its next step (`steer`) or wait to run as its own turn (`queue`).
 */
export const busyInputSchema = z.enum(["redirect", "steer", "queue"]);
export type BusyInput = z.infer<typeof busyInputSchema>;

/** A Bot with what its page and editor show beyond the roster row. */
export const botDetailsSchema = z.object({
  bot: botSchema,
  /** Its instructions: SOUL.md as stored. */
  soul: z.string(),
  answerStyle: answerStyleSchema,
  /** Technical facts for the details section of the Bot page. */
  profile: z.string(),
  provider: z.string().nullable(),
  skills: z.number().int().nonnegative(),
  /** What a message sent while the Bot writes a reply does; null when Hermes could not say. */
  busyInput: busyInputSchema.nullable(),
});
export type BotDetails = z.infer<typeof botDetailsSchema>;

/** What happened to the name and colour Novogent keeps on the profile. */
export const botLookSchema = z.enum(["saved", "unavailable"]);
export type BotLook = z.infer<typeof botLookSchema>;

export const botSavedSchema = z.object({
  bot: botSchema,
  look: botLookSchema,
  /** The parts of its template that did not arrive, by their names; left out when all did. */
  missed: z.array(z.string()).optional(),
});
export type BotSaved = z.infer<typeof botSavedSchema>;

/**
 * What making a Bot takes, each a part of its Hermes setup: its profile, the company's plugin,
 * policy and know-how, its name and look, the main Bot's model accounts, the last checks, and what
 * comes with the template it is made from.
 */
export const botMakeStepSchema = z.enum(["profile", "company", "look", "model", "finish", "parts"]);
export type BotMakeStep = z.infer<typeof botMakeStepSchema>;

/**
 * Making a Bot as it happens: the steps it will take in their order, each step as it starts, then
 * the Bot made. A failure ends the stream with the procedure's error.
 */
export const botMakeEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("steps"), steps: z.array(botMakeStepSchema).min(1) }),
  z.object({ type: z.literal("step"), step: botMakeStepSchema }),
  z.object({ type: z.literal("made"), saved: botSavedSchema }),
]);
export type BotMakeEvent = z.infer<typeof botMakeEventSchema>;

/** The largest Bot file an import accepts. */
export const BOT_FILE_MAX_BYTES = 200 * 1024 * 1024;

/**
 * The raw material of a Bot page's "This week": when the person wrote in the Bot Chat (epoch ms),
 * which tools the Bot used there in that time, and Hermes's per-day cost rows for the month.
 */
export const botWeekSchema = z.object({
  messages: z.array(z.number()),
  tools: z.array(z.object({ name: z.string(), count: z.number().int().nonnegative() })),
  costs: z.array(
    z.object({
      /** The day as Hermes keys it, "2026-11-28", in the server's time zone. */
      day: z.string(),
      estimated: z.number(),
      actual: z.number(),
    }),
  ),
});
export type BotWeek = z.infer<typeof botWeekSchema>;
