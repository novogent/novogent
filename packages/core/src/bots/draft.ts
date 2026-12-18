import type { BotAvatar, BotDetails, BotDraftInput } from "@novogent/api/schemas/bots";

import { sameAvatar } from "./avatar.ts";

import { botNameIssue, suggestName } from "./names.ts";
import {
  composeSoul,
  isComposedSoul,
  readSoul,
  type Personality,
  type PersonalityPreset,
} from "./personality.ts";
import {
  botTemplateById,
  MAIN_BOT_TEMPLATE,
  templateAvatar,
  type BotTemplate,
} from "./templates.ts";

/** The editor's fields: everything a person shapes about a Bot. */
export interface BotDraft {
  name: string;
  hue: number;
  /** What it is for. */
  role: string;
  personality: Personality;
  custom: string;
  template: string | null;
  /** Its parts and own colour; null for a new Bot whose look follows its id. */
  avatar: BotAvatar | null;
  /**
   * The picture it wears instead of its drawn look: the server's address of the one it has
   * (`Bot.image`), a newly chosen picture as a data URL, or null for the drawing.
   */
  image: string | null;
}

export function blankBotDraft(hue: number, personality: PersonalityPreset = "warm"): BotDraft {
  return {
    name: "",
    hue,
    role: "",
    personality,
    custom: "",
    template: null,
    avatar: null,
    image: null,
  };
}

/** A template as the editor's starting point; `role` is the template's translated purpose. */
export function botDraftFromTemplate(
  template: BotTemplate,
  role: string,
  takenNames: Iterable<string>,
): BotDraft {
  return {
    name: suggestName(template, takenNames),
    hue: template.hue,
    role,
    personality: template.personality,
    custom: "",
    template: template.id,
    avatar: templateAvatar(template),
    image: null,
  };
}

/** The main Bot of a new company in its own look and habits; `role` is the template's translated purpose. */
export function mainBotDraft(role: string): BotDraft {
  return botDraftFromTemplate(MAIN_BOT_TEMPLATE, role, []);
}

/** An existing Bot as the editor shows it, with its personality read back from its SOUL. */
export function botDraftFromDetails(details: BotDetails, fallbackHue: number): BotDraft {
  const { personality, custom } = readSoul(
    details.soul,
    botTemplateById(details.bot.template)?.habits,
  );
  return {
    name: details.bot.name,
    hue: details.bot.hue ?? fallbackHue,
    role: details.bot.description,
    personality,
    custom,
    template: details.bot.template,
    avatar: details.bot.avatar,
    image: details.bot.image,
  };
}

export const botDraftReady = (draft: BotDraft) =>
  botNameIssue(draft.name) === null &&
  (draft.personality !== "custom" || draft.custom.trim().length > 0);

const soulOf = (draft: BotDraft) =>
  composeSoul({
    name: draft.name.trim(),
    role: draft.role.trim(),
    personality: draft.personality,
    custom: draft.custom,
    habits: botTemplateById(draft.template)?.habits,
  });

const fieldsOf = (draft: BotDraft, original?: BotDraft) => ({
  name: draft.name.trim(),
  hue: draft.hue,
  role: draft.role.trim(),
  template: draft.template,
  ...(draft.avatar && !sameAvatar(draft.avatar, original?.avatar ?? null)
    ? { avatar: draft.avatar }
    : {}),
  // Only a picture chosen here, or taking one off; the one it has stays where it is.
  ...(draft.image !== (original?.image ?? null) ? { image: draft.image } : {}),
});

/** A new Bot as the API takes it. */
export function newBotInput(draft: BotDraft): BotDraftInput {
  return { ...fieldsOf(draft), soul: soulOf(draft) };
}

/**
 * An edited Bot as the API takes it; `original` is the Bot as it was. A SOUL Novogent did not write
 * stays untouched unless the personality itself changed, and the look and picture are sent only
 * changed.
 */
export function editedBotInput(
  draft: BotDraft,
  original: { draft: BotDraft; soul: string },
): Omit<BotDraftInput, "soul"> & { soul?: string } {
  const voiceChanged =
    original.draft.personality !== draft.personality ||
    original.draft.custom.trim() !== draft.custom.trim();
  if (!voiceChanged && !isComposedSoul(original.soul)) return fieldsOf(draft, original.draft);
  return { ...fieldsOf(draft, original.draft), soul: soulOf(draft) };
}

/** Whether an edit changed anything the person sees or the Bot is told; spaces at the ends do not count. */
export function botDraftChanged(draft: BotDraft, original: BotDraft): boolean {
  return (
    draft.name.trim() !== original.name.trim() ||
    draft.hue !== original.hue ||
    draft.role.trim() !== original.role.trim() ||
    draft.personality !== original.personality ||
    draft.custom.trim() !== original.custom.trim() ||
    draft.image !== original.image ||
    !sameAvatar(draft.avatar, original.avatar)
  );
}

/** The Bot's name for a button ("Create Mira"), or null when it is too long to fit one. */
export function botButtonName(name: string): string | null {
  const trimmed = name.trim();
  return trimmed && trimmed.length <= 18 ? trimmed : null;
}
