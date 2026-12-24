import type { Bot } from "@novogent/api/schemas/bots";
import type { SetupState } from "@novogent/api/schemas/setup";

// Which welcome step a person sees, from what the company Hermes says now and what this device
// remembers. Everyone the welcome greets first picks this device's language and look; then the
// owner (the superadmin) connects a model and meets the main Bot, which starts setting up the
// company with them, and anyone else on an installation that still needs its owner sees a note
// instead of steps they cannot act on.

/** The welcome's screens, each a route under /welcome. */
export type WelcomeStep = "welcome" | "look" | "connect" | "done" | "arrived" | "waiting";

/** Steps a person can skip; a skipped step is not offered again on the same device. */
export type SkippableStep = "connect" | "waiting";

/** Where the welcome goes next: a step, or out of the welcome to the app. */
export type WelcomeTarget = WelcomeStep | "home";

/** What this device remembers of the welcome. */
export interface WelcomeMemory {
  /** The first screen was seen here; coming back goes straight to what is missing. */
  seen: boolean;
  /** The language and look were settled here; the step is not offered again on this device. */
  looked: boolean;
  skipped: readonly SkippableStep[];
}

export const NO_WELCOME_MEMORY: WelcomeMemory = { seen: false, looked: false, skipped: [] };

/**
 * Someone shaped the Bot already: Novogent or another Bot Mode app gave it a colour, a template, a
 * purpose or a name of its own.
 */
export const isShaped = (
  bot: Pick<Bot, "profileName" | "name" | "hue" | "template" | "description">,
) =>
  bot.hue !== null ||
  bot.template !== null ||
  bot.description !== "" ||
  bot.name !== bot.profileName;

/** People work here already: a Bot besides the main one, or any conversation. */
export const inUse = (state: Pick<SetupState, "bots" | "chats">) =>
  state.bots.length > 1 || (state.chats ?? 0) > 0;

/**
 * Nothing made yet: the main Bot alone, never shaped and never talked to. An uncounted Hermes is
 * not fresh, so the welcome never reshapes a main Bot someone already uses.
 */
export const isFresh = (state: Pick<SetupState, "bots" | "chats" | "main">) =>
  state.bots.length <= 1 && state.chats === 0 && !isShaped(state.main);

/** The installation still waits for its owner: no model, or a main Bot nobody has met yet. */
export const needsSetup = (state: Pick<SetupState, "model" | "bots" | "chats" | "main">) =>
  state.model === "missing" || isFresh(state);

const skipped = (memory: WelcomeMemory, step: SkippableStep) => memory.skipped.includes(step);

/** The company's own next step for this person, whatever this device chose for its look. */
function setupStep(state: SetupState, memory: WelcomeMemory): WelcomeTarget {
  if (!state.canSetUp) return needsSetup(state) && !skipped(memory, "waiting") ? "waiting" : "home";
  if (state.model === "missing" && !skipped(memory, "connect")) return "connect";
  return isFresh(state) ? "done" : "arrived";
}

/**
 * The first step this person still has. The language and look come first, once per device, for
 * anyone the welcome has more to show. Then the owner: a model, then meeting the main Bot, else a
 * greeting of the Bots already here; anyone else: the note while the owner is not done.
 */
export function firstMissing(state: SetupState, memory: WelcomeMemory): WelcomeTarget {
  const step = setupStep(state, memory);
  return step !== "home" && !memory.looked ? "look" : step;
}

/**
 * Whether opening the home should go to the welcome instead: only while a setup step is still
 * open, so an installation in use is never held at the door, not even for the look.
 */
export function shouldWelcome(state: SetupState, memory: WelcomeMemory): boolean {
  const step = setupStep(state, memory);
  return step === "connect" || step === "done" || step === "waiting";
}

/**
 * Whether `step` makes sense now. A step that does not (the model is connected, the owner is done)
 * gives way to `firstMissing`.
 */
export function canShow(step: WelcomeStep, state: SetupState): boolean {
  switch (step) {
    case "connect":
      return state.canSetUp && state.model !== "ready";
    case "done":
      return state.canSetUp;
    case "waiting":
      return !state.canSetUp && needsSetup(state);
    // Somebody no Bot is open to has none to greet.
    case "arrived":
      return state.bots.length > 0;
    default:
      return true;
  }
}

/** The memory once this device's language and look are settled. */
export const withLooked = (memory: WelcomeMemory): WelcomeMemory => ({ ...memory, looked: true });

/** The memory after skipping `step`. */
export function withSkipped(memory: WelcomeMemory, step: SkippableStep): WelcomeMemory {
  return skipped(memory, step) ? memory : { ...memory, skipped: [...memory.skipped, step] };
}

/** The storage key of `WelcomeMemory` on a device. */
export const WELCOME_MEMORY_KEY = "novogent:welcome";

const SKIPPABLE: readonly SkippableStep[] = ["connect", "waiting"];
const isSkippable = (value: unknown): value is SkippableStep =>
  typeof value === "string" && (SKIPPABLE as readonly string[]).includes(value);

/** Reads what a device stored; anything unreadable is a device that remembers nothing. */
export function parseWelcomeMemory(raw: string | null): WelcomeMemory {
  if (!raw) return NO_WELCOME_MEMORY;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return NO_WELCOME_MEMORY;
    const seen = "seen" in value && value.seen === true;
    const looked = "looked" in value && value.looked === true;
    const list = "skipped" in value && Array.isArray(value.skipped) ? value.skipped : [];
    return { seen, looked, skipped: [...new Set(list.filter(isSkippable))] };
  } catch {
    return NO_WELCOME_MEMORY;
  }
}

export function serializeWelcomeMemory(memory: WelcomeMemory): string {
  return JSON.stringify({ seen: memory.seen, looked: memory.looked, skipped: memory.skipped });
}
