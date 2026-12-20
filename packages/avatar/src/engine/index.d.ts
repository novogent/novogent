import type { BotFaceState } from "@novogent/tokens";

import type { AvatarExpression } from "../expressions.ts";
import type { AvatarLook } from "../look.ts";

/** The live face, `<ng-avatar>`. Its other methods are the engine's own. */
export class AvatarElement extends HTMLElement {
  /** Puts a whole look on (`wornLook`); a part that did not change costs nothing. */
  wear(look: AvatarLook): this;
  /** Moves to a moment of the Bot's work, at a place where the running loop can be left. */
  enter(moment: BotFaceState): this;
  /**
   * Plays one expression over the moment the face is at, then goes back to that moment; one that has
   * no end of its own is shown for a few seconds.
   */
  express(expression: AvatarExpression): this;
  /** How loud the voice is (0 to 1) while the face listens or speaks; a pair is low and high tones. */
  setVoiceLevel(level: number | readonly [number, number]): void;
}

export interface AvatarElementEvents {
  /** The face looks the way it was asked to for the first time. */
  "face-shown": CustomEvent<undefined>;
  /** An expression began, ended or was cut short. */
  "action-state": CustomEvent<{
    action: string;
    phase: "start" | "end" | "cancel";
    source: string;
  }>;
}

declare global {
  interface HTMLElementTagNameMap {
    "ng-avatar": AvatarElement;
  }
}

/** Loads the skin painters ahead of the first skin. */
export function loadSkins(): Promise<unknown>;

/** The `#rrggbb` a skin reads as from afar; null for an id no skin has. */
export function skinColor(skin: string): string | null;

/** Whether a skin takes another eye colour; the others are drawn with their own eyes. */
export function takesEyeColor(skin: string): boolean;

/**
 * The address of one still picture of a look as it faces you, for small faces that would not be
 * worth a live one each. Looks that draw the same share a picture.
 */
export function pictureOf(look: AvatarLook, options?: { closed?: boolean }): Promise<string>;
