import {
  ANSWER_RULES_MAX,
  BOT_SOUL_MAX,
  type AnswerStyle,
  type BotAvatar,
  type BotDetails,
  type BotDraftInput,
} from "@novogent/api/schemas/bots";

import { sameAvatar } from "./avatar.ts";
import {
  AS_INSTRUCTED,
  instructionsOpening,
  opensWith,
  reopened,
  sameAnswerStyle,
  sameText,
  startingInstructions,
} from "./instructions.ts";
import { botNameIssue, suggestName } from "./names.ts";
import { MAIN_BOT_TEMPLATE, templateAvatar, type BotTemplate } from "./templates.ts";

/** The editor's fields: everything a person shapes about a Bot. */
export interface BotDraft {
  name: string;
  hue: number;
  /** What it is for. */
  role: string;
  /** Its instructions, whole (its SOUL.md). */
  soul: string;
  /**
   * The opening Novogent wrote at the start of `soul`, which follows the name and the role; null
   * once the person rewrote it, and from then on Novogent leaves the text alone.
   */
  opening: string | null;
  answerStyle: AnswerStyle;
  template: string | null;
  /** Its parts and own colour; null for a new Bot whose look follows its id. */
  avatar: BotAvatar | null;
  /**
   * The picture it wears instead of its drawn look: the server's address of the one it has
   * (`Bot.image`), a newly chosen picture as a data URL, or null for the drawing.
   */
  image: string | null;
}

export function blankBotDraft(hue: number): BotDraft {
  return {
    name: "",
    hue,
    role: "",
    soul: "",
    opening: "",
    answerStyle: { ...AS_INSTRUCTED, tone: "warm" },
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
  const name = suggestName(template, takenNames);
  const opening = instructionsOpening(name, role);
  return {
    name,
    hue: template.hue,
    role,
    soul: startingInstructions(opening, template.habits),
    opening,
    answerStyle: { ...AS_INSTRUCTED, ...template.answers },
    template: template.id,
    avatar: templateAvatar(template),
    image: null,
  };
}

/** The main Bot of a new company in its own look and habits; `role` is the template's translated purpose. */
export function mainBotDraft(role: string): BotDraft {
  return botDraftFromTemplate(MAIN_BOT_TEMPLATE, role, []);
}

/** An existing Bot as the editor shows it. */
export function botDraftFromDetails(details: BotDetails, fallbackHue: number): BotDraft {
  const { name, description, hue, template, avatar, image } = details.bot;
  const opening = instructionsOpening(name, description);
  return {
    name,
    hue: hue ?? fallbackHue,
    role: description,
    soul: details.soul,
    opening: opensWith(details.soul, opening) ? opening : null,
    answerStyle: details.answerStyle,
    template,
    avatar,
    image,
  };
}

/**
 * The draft with the person's change. A new name or purpose rewrites the opening of the
 * instructions while it is still Novogent's; editing the opening itself makes it the person's.
 */
export function editBotDraft(draft: BotDraft, change: Partial<BotDraft>): BotDraft {
  const next = { ...draft, ...change };
  if (change.soul !== undefined) {
    const kept = draft.opening !== null && change.soul.startsWith(draft.opening);
    return { ...next, opening: kept ? draft.opening : null };
  }
  if (draft.opening === null || (change.name === undefined && change.role === undefined)) {
    return next;
  }
  const opening = instructionsOpening(next.name, next.role);
  return { ...next, opening, soul: reopened(draft.soul, draft.opening, opening) };
}

/** Why the instructions cannot be saved, or null when they can; unchanged ones always can. */
export function instructionsIssue(draft: BotDraft, original?: BotDraft): "empty" | "long" | null {
  if (original && sameText(draft.soul, original.soul)) return null;
  if (!draft.soul.trim()) return "empty";
  return savedSoul(draft).length > BOT_SOUL_MAX ? "long" : null;
}

/** Whether the person's rules for its answers are too long to save. */
export const answerRulesTooLong = (draft: BotDraft) =>
  draft.answerStyle.rules.trim().length > ANSWER_RULES_MAX;

/** Whether the draft can be saved; `original` is the Bot as it was. */
export const botDraftReady = (draft: BotDraft, original?: BotDraft) =>
  botNameIssue(draft.name) === null &&
  instructionsIssue(draft, original) === null &&
  !answerRulesTooLong(draft);

const savedSoul = (draft: BotDraft) => `${draft.soul.trim()}\n`;
const savedStyle = ({ answerStyle }: BotDraft): AnswerStyle => ({
  ...answerStyle,
  rules: answerStyle.rules.trim(),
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
  return { ...fieldsOf(draft), soul: savedSoul(draft), answerStyle: savedStyle(draft) };
}

/**
 * An edited Bot as the API takes it; `original` is the Bot as it was. The instructions, the way it
 * answers, its look and its picture are sent only changed, so a save never writes back a text that
 * changed elsewhere meanwhile.
 */
export function editedBotInput(
  draft: BotDraft,
  original: BotDraft,
): Omit<BotDraftInput, "soul"> & { soul?: string } {
  return {
    ...fieldsOf(draft, original),
    ...(sameText(draft.soul, original.soul) ? {} : { soul: savedSoul(draft) }),
    ...(sameAnswerStyle(draft.answerStyle, original.answerStyle)
      ? {}
      : { answerStyle: savedStyle(draft) }),
  };
}

/** Whether an edit changed anything the person sees or the Bot is told; spaces at the ends do not count. */
export function botDraftChanged(draft: BotDraft, original: BotDraft): boolean {
  return (
    draft.name.trim() !== original.name.trim() ||
    draft.hue !== original.hue ||
    draft.role.trim() !== original.role.trim() ||
    !sameText(draft.soul, original.soul) ||
    !sameAnswerStyle(draft.answerStyle, original.answerStyle) ||
    draft.image !== original.image ||
    !sameAvatar(draft.avatar, original.avatar)
  );
}

/** The Bot's name for a button ("Create Mira"), or null when it is too long to fit one. */
export function botButtonName(name: string): string | null {
  const trimmed = name.trim();
  return trimmed && trimmed.length <= 18 ? trimmed : null;
}
