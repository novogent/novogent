import { machineSchema } from "./enrollment.ts";
import {
  ANTENNA_BOUNCE,
  ANTENNA_SIZE,
  AVATAR_EXPRESSIONS,
  AVATAR_NAPS,
  AVATAR_SHAPES,
  AVATAR_SKIN_SERIES,
  AVATAR_SKINS,
  AVATAR_VOICE_LOOKS,
  AVATAR_WAKES,
  PLAIN_ANTENNA,
  PLAIN_HABITS,
  plainLook,
  SHAPE_SETTING_IDS,
  SHAPE_SETTINGS,
  type AvatarLook,
} from "@novogent/avatar";
import { BOT_STATES } from "@novogent/tokens";
import { z } from "zod";

import { COMPANY_BOT_ID, PROFILE_NAME_PATTERN } from "./bot-id.ts";
import { botPictureSchema } from "./picture.ts";
import { startersSchema } from "./starters.ts";

export const botIdSchema = z.string().regex(COMPANY_BOT_ID, "Invalid Bot ID");
export const profileNameSchema = z
  .string()
  .regex(PROFILE_NAME_PATTERN, "Invalid Hermes profile name");

/**
 * Names Hermes refuses for a new profile, or that collide with a `hermes` subcommand when Hermes
 * writes the profile's command alias (`hermes_cli/profiles.py`), and "new" and "from-link", whose
 * chat addresses would be the new Bot screens' (`/bots/new`, `/bots/from-link`).
 */
const RESERVED_PROFILE_NAMES: ReadonlySet<string> = new Set([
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

/** Only new profiles must avoid reserved command and route names. */
export const newProfileNameSchema = profileNameSchema.refine(
  (name) => !RESERVED_PROFILE_NAMES.has(name),
  {
    message: "This profile name is reserved",
  },
);

/** Letters NFKD leaves whole: the dotless i, and a few that are not accented forms. */
const FOLD: Record<string, string> = { ı: "i", ø: "o", æ: "ae", œ: "oe", ß: "ss", đ: "d", ł: "l" };

/** A typed name as Hermes takes one: lower-case letters and digits with dashes; empty when none is left. */
export const plainName = (name: string, max: number): string =>
  name
    .toLocaleLowerCase("en")
    .replace(/[ıøæœßđł]/g, (ch) => FOLD[ch] ?? ch)
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max)
    .replace(/-+$/, "");

/**
 * The local profile name for a display name. "Zoë's Helper" becomes "zoes-helper" and
 * "Işık" becomes "isik". A taken or reserved name gets "-2", "-3" and so on.
 */
export function profileNameFor(name: string, takenProfiles: Iterable<string>): string {
  const taken = new Set(takenProfiles);
  const base = plainName(name, 40) || "bot";
  if (!taken.has(base) && newProfileNameSchema.safeParse(base).success) return base;
  for (let n = 2; n <= taken.size + 2; n += 1) {
    const candidate = `${base}-${n}`;
    if (!taken.has(candidate)) return newProfileNameSchema.parse(candidate);
  }
  throw new Error("No free profile name");
}

/** Whether the profile name is the one a Bot of this display name gets, numbered or not. */
export function isNamedAfter(profile: string, name: string): boolean {
  const base = plainName(name, 40);
  return (
    profile === base ||
    (profile.startsWith(`${base}-`) && /^\d+$/.test(profile.slice(base.length + 1)))
  );
}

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
  /** Null keeps replies brief by default and allows detail when needed. */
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

const skinSchema = z
  .string()
  .refine((id) => AVATAR_SKINS.includes(id), "No skin has this id")
  .meta({
    description: `What the head is made of, as a four or three digit id: ${AVATAR_SKIN_SERIES.map(
      ({ id, skins }) => `${[...skins].sort()[0]} to ${[...skins].sort().at(-1)} ${id}`,
    ).join(", ")}. Null is a head in one colour.`,
  });

const plain = plainLook();
const lookFields = z.strictObject({
  shape: z.enum(AVATAR_SHAPES),
  /** The shape's settings that differ from its own; which it has and their ranges depend on it. */
  tune: z.partialRecord(z.enum(SHAPE_SETTING_IDS), z.number()).default({}),
  skin: skinSchema.nullable().default(plain.skin),
  color: botColorSchema.nullable().default(plain.color),
  eyeColor: z
    .union([botColorSchema, z.literal("transparent")])
    .nullable()
    .default(plain.eyeColor),
  eyeStyle: z.enum(["round", "sharp"]).default(plain.eyeStyle),
  view: z.enum(["2d", "3d"]).default(plain.view),
  antenna: z
    .strictObject({
      shown: z.boolean().default(PLAIN_ANTENNA.shown),
      size: z.number().min(ANTENNA_SIZE.min).max(ANTENNA_SIZE.max).default(PLAIN_ANTENNA.size),
      bounce: z
        .number()
        .min(ANTENNA_BOUNCE.min)
        .max(ANTENNA_BOUNCE.max)
        .default(PLAIN_ANTENNA.bounce),
    })
    .prefault({}),
  voiceLook: z.enum(AVATAR_VOICE_LOOKS).nullable().default(plain.voiceLook),
  /** What it plays at a moment of its work instead of that moment's usual expression. */
  moments: z.partialRecord(z.enum(BOT_STATES), z.enum(AVATAR_EXPRESSIONS)).default({}),
  habits: z
    .strictObject({
      lookAround: z.boolean().default(PLAIN_HABITS.lookAround),
      followPointer: z.boolean().default(PLAIN_HABITS.followPointer),
      petting: z.boolean().default(PLAIN_HABITS.petting),
      squeeze: z.boolean().default(PLAIN_HABITS.squeeze),
      tug: z.boolean().default(PLAIN_HABITS.tug),
      sleepAfter: z.literal(AVATAR_NAPS).default(PLAIN_HABITS.sleepAfter),
      wakeOn: z.enum(AVATAR_WAKES).default(PLAIN_HABITS.wakeOn),
    })
    .prefault({}),
});

function tuneFits(look: Pick<AvatarLook, "shape" | "tune">, ctx: z.RefinementCtx): void {
  for (const [id, value] of Object.entries(look.tune)) {
    const range = SHAPE_SETTINGS[look.shape].find((setting) => setting.id === id);
    if (range && value !== undefined && value >= range.min && value <= range.max) continue;
    ctx.addIssue({
      code: "custom",
      path: ["tune", id],
      message: range
        ? `Between ${range.min} and ${range.max} for the shape ${look.shape}`
        : `The shape ${look.shape} has no such setting`,
    });
  }
}

/**
 * How a Bot looks and moves: its shape, what it is made of, its eyes, its antenna, what it plays at
 * each moment of its work and its habits (`AvatarLook`). Only the shape is needed; the rest starts
 * plain. Novogent keeps it in the profile's ui_meta.
 */
export const botAvatarSchema = lookFields.superRefine(tuneFits);
export type BotAvatar = z.infer<typeof botAvatarSchema>;

/** The look a ready-made Bot comes with; its colour is the hue it is given. */
export const templateLookSchema = lookFields.omit({ color: true }).superRefine(tuneFits);

export const botMachineSchema = machineSchema
  .pick({ id: true, label: true, primary: true, lastSeenAt: true })
  .extend({
    state: z.enum(["checking", "online", "offline"]),
  });

export const botSchema = z.object({
  /** A presentation hint. Only the server's binding chooses a Bot's destination. */
  machine: botMachineSchema.optional(),
  id: botIdSchema,
  /** Local to one installation. Used for profile creation and the technical details screen. */
  profileName: profileNameSchema,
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
  /**
   * The ways to start a chat with it, at most three; an empty list shows the general ones. Null goes
   * back to those of its template; left out, they stay as they are.
   */
  starters: startersSchema.nullable().optional(),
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
  /** The ways to start a chat with it, whatever they need; none shows the general ones. */
  starters: startersSchema,
  /** Technical facts for the details section of the Bot page. */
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
