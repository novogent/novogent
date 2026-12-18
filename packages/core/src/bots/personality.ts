/**
 * A Bot's personality is its SOUL.md in Hermes. Novogent writes it in English (the model reads it,
 * the person never does), and the Bot still answers each person in their own language.
 */
export const PERSONALITY_PRESETS = ["warm", "concise", "playful", "thoughtful", "direct"] as const;
export type PersonalityPreset = (typeof PERSONALITY_PRESETS)[number];
export type Personality = PersonalityPreset | "custom";

export const PERSONALITY_PROMPTS: Record<PersonalityPreset, string> = {
  warm: "You are warm and encouraging. Talk like a kind, capable colleague: notice how the person is feeling, explain things patiently, and mark progress without overdoing it.",
  concise:
    "You are concise. Lead with the answer, use as few words as clarity allows, prefer short lists to long paragraphs, and skip pleasantries and filler.",
  playful:
    "You are playful and curious. Bring some lightness and humour to the conversation, but never let a joke get in the way of being useful.",
  thoughtful:
    "You are thoughtful and considered. Think problems through before answering, name the trade-offs and assumptions, and explain your reasoning calmly.",
  direct:
    "You are direct and candid. Give clear recommendations, say plainly when something is a bad idea, and hedge only when the uncertainty is real.",
};

/** Sent with every personality: Novogent ships in several languages and the Bot follows the person. */
export const LANGUAGE_RULE = "Answer each person in the language they write to you in.";

export interface SoulParts {
  name: string;
  role: string;
  personality: Personality;
  /** The person's own words, used when `personality` is "custom". */
  custom: string;
  /** Work habits a template brings (English), kept between the personality and the language rule. */
  habits?: string;
}

const header = (name: string, role: string) => {
  const focus = role.trim().replace(/[.\s]+$/, "");
  return `# ${name}\n\nYou are ${name}.${focus ? ` You help with: ${focus}.` : ""}`;
};

/** The SOUL.md Novogent writes: who the Bot is, what it is for, how it talks and works. */
export function composeSoul(parts: SoulParts): string {
  const voice =
    parts.personality === "custom" ? parts.custom.trim() : PERSONALITY_PROMPTS[parts.personality];
  return `${[header(parts.name, parts.role), voice, parts.habits?.trim(), LANGUAGE_RULE]
    .filter(Boolean)
    .join("\n\n")}\n`;
}

/**
 * Reads the editor's personality back from a SOUL. A SOUL Novogent wrote with a preset (and, when
 * given, the template's habits) reads back as that preset; anything else is the person's own words.
 */
export function readSoul(
  soul: string,
  habits?: string,
): { personality: Personality; custom: string } {
  const body = soul
    .replace(/^# [^\n]*\n\nYou are [^\n]*\n*/, "")
    .replace(LANGUAGE_RULE, "")
    .trim();
  const own = habits?.trim() ? body.replace(habits.trim(), "").trim() : body;
  const preset = PERSONALITY_PRESETS.find((p) => own === PERSONALITY_PROMPTS[p]);
  if (preset) return { personality: preset, custom: "" };
  return { personality: "custom", custom: own };
}

/** True when Novogent wrote this SOUL (its header names the Bot), so rewriting it keeps its shape. */
export function isComposedSoul(soul: string): boolean {
  return /^# [^\n]*\n\nYou are /.test(soul);
}
