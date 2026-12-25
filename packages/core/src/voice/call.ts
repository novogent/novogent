import type { SpeechLanguage } from "@novogent/api/schemas/appearance";

/**
 * A call with a Bot, as every client shows it. The person talks, the Bot answers out loud, and each
 * exchange is an ordinary message in the Bot Chat. This is the pure state; `useCall` drives it from
 * the microphone, the voice and the chat.
 */

export type CallPhase =
  | "connecting"
  /** The microphone is open and it is the person's turn. */
  | "listening"
  /** The person is talking. */
  | "hearing"
  /** The person's words are being turned into text. */
  | "transcribing"
  /** The Bot is thinking or working on the answer. */
  | "thinking"
  | "speaking"
  /** The Bot needs the person on screen (an approval, a question, a key). */
  | "waiting"
  | "ended";

/** What stops the call from working, said in the person's terms. */
export type CallProblem =
  /** The browser or the person refused the microphone. */
  | "micDenied"
  | "micMissing"
  /** Another app holds the microphone. */
  | "micBusy"
  /** The page is not a secure context, where browsers lend no microphone. */
  | "micInsecure"
  | "micFailed"
  /** Hermes has no speech-to-text or text-to-speech it can use for this Bot. */
  | "notSetUp"
  /** The Bot's live voice would not start (no key, the vendor refused, the line dropped). */
  | "liveFailed"
  | "notHeard"
  | "notSent"
  | "notSpoken"
  | "replyFailed";

export interface CallSentence {
  /** Grows with each sentence, so a client can tell a new one from the same text again. */
  id: number;
  text: string;
}

export interface CallState {
  phase: CallPhase;
  muted: boolean;
  /** Folded back into the chat ("Type instead"); the call holds and listens to nothing. */
  folded: boolean;
  /** What the person said last, until the Bot has answered it; while they talk, the words so far. */
  you: string | null;
  /** The sentence the Bot is saying now. */
  spoken: CallSentence | null;
  problem: CallProblem | null;
  /** The Bot said goodbye: once it is quiet, the line waits a moment and then ends. */
  leaving: boolean;
  /** The goodbye is said and the line is waiting for "oh, one more thing". */
  parting: boolean;
  /** The next spoken turn says that the person talked over the Bot. */
  interrupted: boolean;
  /** Nobody has spoken for a while: the Bot asked whether the person is there, and waits. */
  asking: boolean;
  /** The call ended by itself because nobody spoke. */
  unheard: boolean;
  /** The language the call hears the person in; the person or the Bot can move it. */
  language: SpeechLanguage;
  startedAt: number;
  endedAt: number | null;
}

export type CallEvent =
  | { type: "start"; at: number; language: SpeechLanguage }
  /** The person picked another language, or the Bot's reply moved the call to one. */
  | { type: "language"; language: SpeechLanguage }
  /** The microphone is open: it can hear the person. */
  | { type: "ready" }
  | { type: "problem"; problem: CallProblem }
  | { type: "speech" }
  /** The words heard so far of the turn the person is saying. */
  | { type: "partial"; text: string }
  | { type: "nothing" }
  | { type: "heard" }
  | { type: "transcribed"; text: string }
  /** The Bot's answer is under way, or it needs the person on screen. */
  | { type: "working" }
  | { type: "waiting" }
  | { type: "saying"; sentence: CallSentence }
  /** The reply ends with the hang-up mark. */
  | { type: "goodbye" }
  /** The reply is written and every sentence of it said. */
  | { type: "quiet" }
  /** A live voice stopped talking while the Bot still works on the answer. */
  | { type: "paused" }
  /** The person answered while the Bot is still on their request, which goes on. */
  | { type: "back" }
  | { type: "barge" }
  /** The Bot asks whether the person is still there. */
  | { type: "unsure" }
  /** The person showed they are. */
  | { type: "here" }
  | { type: "sent" }
  | { type: "hangUp"; at: number; unheard?: true }
  | { type: "mute"; muted: boolean }
  | { type: "fold"; folded: boolean };

export const initialCallState: CallState = {
  phase: "connecting",
  muted: false,
  folded: false,
  you: null,
  spoken: null,
  problem: null,
  leaving: false,
  parting: false,
  interrupted: false,
  asking: false,
  unheard: false,
  language: "auto",
  startedAt: 0,
  endedAt: null,
};

/** Saying something after the Bot's goodbye keeps the call going. */
const stay = { leaving: false, parting: false } as const;

export function callReducer(state: CallState, event: CallEvent): CallState {
  if (state.phase === "ended" && event.type !== "start") return state;
  switch (event.type) {
    case "start":
      return { ...initialCallState, startedAt: event.at, language: event.language };
    case "language":
      return state.language === event.language ? state : { ...state, language: event.language };
    case "ready":
      return state.phase === "connecting"
        ? { ...state, phase: "listening", problem: null }
        : { ...state, problem: null };
    case "problem":
      return { ...state, problem: event.problem };
    case "speech":
      // The line holds while the person talks; whether it goes on depends on what they said.
      return { ...state, parting: false, phase: "hearing", you: null, problem: null };
    case "partial":
      return state.phase === "hearing" || state.phase === "transcribing"
        ? { ...state, you: event.text.trim() || null }
        : state;
    case "nothing":
      return state.phase === "hearing"
        ? { ...state, phase: "listening", parting: state.leaving, you: null }
        : state;
    case "heard":
      return { ...state, phase: "transcribing" };
    case "transcribed":
      return event.text.trim()
        ? { ...state, ...stay, phase: "thinking", you: event.text.trim(), spoken: null }
        : { ...state, phase: "listening", parting: state.leaving };
    case "sent":
      return { ...state, interrupted: false };
    case "working":
      return state.phase === "waiting" ? { ...state, phase: "thinking" } : state;
    case "waiting":
      return state.phase === "speaking" ? state : { ...state, phase: "waiting" };
    case "saying":
      return { ...state, phase: "speaking", spoken: event.sentence };
    case "goodbye":
      return { ...state, leaving: true };
    case "quiet":
      if (state.phase === "hearing" || state.phase === "transcribing") return state;
      return {
        ...state,
        phase: "listening",
        you: null,
        spoken: null,
        parting: state.leaving,
      };
    case "paused":
      return state.phase === "speaking" ? { ...state, phase: "thinking", spoken: null } : state;
    case "back":
      return { ...state, phase: "thinking", you: null, spoken: null };
    case "unsure":
      return { ...state, asking: true };
    case "here":
      return state.asking ? { ...state, asking: false } : state;
    case "barge":
      return {
        ...state,
        ...stay,
        phase: "hearing",
        spoken: null,
        you: null,
        interrupted: true,
      };
    case "hangUp":
      return {
        ...state,
        ...stay,
        phase: "ended",
        endedAt: event.at,
        spoken: null,
        you: null,
        asking: false,
        unheard: event.unheard ?? false,
      };
    case "mute":
      return { ...state, muted: event.muted };
    case "fold":
      return { ...state, folded: event.folded };
  }
}

/** How long the line waits after the Bot's goodbye for one more thing. */
export const PARTING_MS = 1200;
/** How long "Call ended" shows before the call folds away. */
export const ENDED_MS = 1400;

/**
 * The microphone for the call's current state: the person's turn, talking over the Bot while it
 * answers, or nothing while a turn is turned into text, the Bot needs the screen, or it is folded.
 * The Bot asking whether the person is there hears the answer even while it needs the screen.
 */
export function listenModeFor(state: CallState): "listen" | "barge" | "off" {
  if (state.muted || state.folded) return "off";
  switch (state.phase) {
    case "listening":
    case "hearing":
      return "listen";
    case "thinking":
    case "speaking":
      return "barge";
    case "waiting":
      return state.asking ? "listen" : "off";
    default:
      return "off";
  }
}

/** A call's or a recording's running time, as a phone shows it: "0:07", "12:40", "1:02:09". */
export function callClock(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = String(seconds % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}
