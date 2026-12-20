import type { BotFaceState } from "@novogent/tokens";

/** Everything a face can play, in the groups the editor shows them. */
export const EXPRESSION_GROUPS = {
  calm: ["idle", "observe", "think", "ponder", "bored", "doze", "sleep", "wake"],
  talking: ["input", "listening", "speaking", "affirm", "bow", "shake", "refuse"],
  waiting: [
    "waiting",
    "waiting-wrap",
    "waiting-wave",
    "waiting-bloom",
    "waiting-cross",
    "shape-wait",
    "progress-eyes",
    "inspect",
    "random",
  ],
  feelings: [
    "success",
    "bounce",
    "smug",
    "smug-bounce",
    "wink",
    "love",
    "beat",
    "puppy-eyes",
    "surprise",
    "wary",
    "failure",
    "angry",
    "dizzy",
  ],
  antics: ["sneeze", "fly-left", "fly-right", "fly-up", "fly-down"],
} as const;

export type ExpressionGroup = keyof typeof EXPRESSION_GROUPS;
export type AvatarExpression = (typeof EXPRESSION_GROUPS)[ExpressionGroup][number];

export const AVATAR_EXPRESSIONS: readonly AvatarExpression[] =
  Object.values(EXPRESSION_GROUPS).flat();

/** The colours that flow around the face while a Bot listens, thinks or speaks in a call. */
export const AVATAR_VOICE_LOOKS = [
  "colorful",
  "ocean",
  "sunset",
  "forest",
  "candy",
  "ice",
  "gold",
  "mono",
] as const;
export type AvatarVoiceLook = (typeof AVATAR_VOICE_LOOKS)[number];

/** What a face plays at each moment until its look chooses something else. */
export const MOMENT_EXPRESSIONS: Readonly<Record<BotFaceState, AvatarExpression>> = {
  idle: "idle",
  typing: "input",
  listening: "listening",
  thinking: "think",
  working: "waiting-wave",
  waiting: "puppy-eyes",
  speaking: "speaking",
  done: "success",
  error: "failure",
  offline: "sleep",
};
