import type { BotFaceState } from "@novogent/tokens";

import type { CallPhase, CallProblem, CallState } from "./call.ts";

/** The Bot's face in each part of a call. */
export const CALL_FACE: Record<CallPhase, BotFaceState> = {
  connecting: "idle",
  listening: "listening",
  hearing: "listening",
  transcribing: "thinking",
  thinking: "thinking",
  speaking: "speaking",
  waiting: "waiting",
  ended: "idle",
};

export const CALL_PROBLEM_TEXT = {
  micDenied: "voice.problems.micDenied",
  micMissing: "voice.problems.micMissing",
  micBusy: "voice.problems.micBusy",
  micInsecure: "voice.problems.micInsecure",
  micFailed: "voice.problems.micFailed",
  notSetUp: "call.problems.notSetUp",
  notHeard: "call.problems.notHeard",
  notSent: "call.problems.notSent",
  notSpoken: "call.problems.notSpoken",
  replyFailed: "call.problems.replyFailed",
  liveFailed: "call.problems.liveFailed",
} as const satisfies Record<CallProblem, string>;

/** The microphone is what failed, so asking for it again may help. */
export const isMicProblem = (problem: CallProblem): boolean =>
  CALL_PROBLEM_TEXT[problem].startsWith("voice.");

const PHASE_TEXT = {
  connecting: "call.status.connecting",
  listening: "call.status.listening",
  hearing: "call.status.listening",
  transcribing: "call.status.transcribing",
  thinking: "call.status.thinking",
  speaking: "call.status.speaking",
  waiting: "call.status.waiting",
  ended: "call.status.ended",
} as const satisfies Record<CallPhase, string>;

/** The line that says where the call is; the Bot's own work replaces it while it thinks. */
export const callStatusKey = (state: Pick<CallState, "phase" | "muted" | "unheard">) => {
  if (state.unheard) return "call.status.unheard";
  return state.muted && state.phase !== "ended" ? "call.status.muted" : PHASE_TEXT[state.phase];
};
