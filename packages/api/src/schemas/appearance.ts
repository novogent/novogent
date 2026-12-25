import { z } from "zod";

import { foldIdSchema, placeIdSchema } from "./section-id.ts";
import { timezoneSchema } from "./time-zone.ts";

// How Novogent looks to one person, on every device they sign in on. Each device also keeps the
// last values it saw, so its first frame and the sign-in page already wear them.

export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

export const TEXT_SIZES = ["small", "default", "large", "larger", "largest"] as const;
export type TextSize = (typeof TEXT_SIZES)[number];

/** The wide frame's list of chats, in CSS pixels: its narrowest, widest and usual width. */
export const LIST_WIDTH = { min: 240, max: 440, usual: 340 } as const;

/**
 * The side panel beside a chat, in CSS pixels: its narrowest, widest and usual width. A file it
 * reads fits the width it has. The room beside the thread can hold it narrower than `max`.
 */
export const PANEL_WIDTH = { min: 280, max: 1200, usual: 440 } as const;

/** How wide a chat's messages and composer run in a wide window: the reading column, more, or all of it. */
export const CHAT_WIDTHS = ["usual", "wide", "full"] as const;
export type ChatWidth = (typeof CHAT_WIDTHS)[number];

/** How many chats one person can pin over their list. */
export const PINS_MAX = 50;

/** A spoken language as a two- or three-letter code (`tr`, `en`). */
const languageCodeSchema = z.string().regex(/^[a-z]{2,3}$/);

/** An interface language, with the script or region that tells it apart (`tr`, `pt-BR`, `zh-Hans`). */
export const interfaceLanguageSchema = z
  .string()
  .regex(/^[a-z]{2,3}(?:-[A-Z][a-z]{3})?(?:-[A-Z]{2})?$/);

/** The language a person speaks to Bots, or `auto` to have each recording's language detected. */
export const speechLanguageSchema = z.union([z.literal("auto"), languageCodeSchema]);
export type SpeechLanguage = z.infer<typeof speechLanguageSchema>;

export const appearanceSchema = z.object({
  /** Null until the person chooses one; the device's own choice holds meanwhile. */
  theme: z.enum(THEMES).nullable(),
  textSize: z.enum(TEXT_SIZES).nullable(),
  /** A language code; null follows the device's languages. Clients keep only the ones they ship. */
  language: interfaceLanguageSchema.nullable(),
  /** What they speak on calls and in recordings; null is the language the app shows them in. */
  speechLanguage: speechLanguageSchema.nullable(),
  /** The time zone they read and type times in; null is the one of the device they are on. */
  timeZone: timezoneSchema.nullable(),
  /** The zone of the device they last opened Novogent on, which the app writes, not the person. */
  deviceTimeZone: timezoneSchema.nullable(),
  /** The list of chats beside the page from 900 px: its width (null for the usual one) and folded to faces. */
  listWidth: z.number().int().min(LIST_WIDTH.min).max(LIST_WIDTH.max).nullable(),
  listFolded: z.boolean(),
  /** The page rail from 900 px folded to its icons. */
  railFolded: z.boolean(),
  /** From 900 px the page rail and the list of chats are both out of sight, whatever their folds. */
  columnsHidden: z.boolean(),
  chatWidth: z.enum(CHAT_WIDTHS),
  /** A Bot's steps listed open while it works; folded to the latest step otherwise. */
  stepsOpen: z.boolean(),
  /** A side check of a Bot's longer work for them notes what they might miss, beside the chat. */
  lookout: z.boolean(),
  /** After a reply in their own chat, the next message they might send stands faded in the box. */
  suggestNext: z.boolean(),
  /** The chat's side panel; null for the usual width. */
  panelWidth: z.number().int().min(PANEL_WIDTH.min).max(PANEL_WIDTH.max).nullable(),
  /**
   * The sections in the person's order, with `LOOSE_PLACE` where the Bots on no section sit. A
   * section missing here follows the others in the order it was made.
   */
  sectionOrder: z.array(placeIdSchema).max(500),
  /** The sections, `LOOSE_PLACE` and `PINNED_PLACE`, the person folded. */
  foldedSections: z.array(foldIdSchema).max(500),
  /** The ids of the Bots and group chats pinned over the list, in the order they were pinned. */
  pinnedChats: z.array(z.string().min(1).max(200)).max(PINS_MAX),
});
export type Appearance = z.infer<typeof appearanceSchema>;

/** What a person has not chosen yet. */
export const DEFAULT_APPEARANCE: Appearance = {
  theme: null,
  textSize: null,
  language: null,
  speechLanguage: null,
  timeZone: null,
  deviceTimeZone: null,
  listWidth: null,
  listFolded: false,
  railFolded: false,
  columnsHidden: false,
  chatWidth: "usual",
  stepsOpen: false,
  lookout: false,
  suggestNext: false,
  panelWidth: null,
  sectionOrder: [],
  foldedSections: [],
  pinnedChats: [],
};

/** A change to some of it; what is left out stays as it is. */
export const appearancePatchSchema = appearanceSchema.partial();
export type AppearancePatch = z.infer<typeof appearancePatchSchema>;
